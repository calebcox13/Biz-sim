import { randomUUID } from "node:crypto";
import { prisma } from "@/server/db/prisma";
import {
  advanceDays,
  createInitialState,
  type Company as EngineCompany,
  type CyclePhase,
  type DomainEvent,
  type GameState,
} from "@/engine";
import type { Company, EconomyState, GameSession } from "@prisma/client";

/**
 * Event types written to EventLogEntry. Everything else is returned to the
 * caller for that one request but not persisted, keeping the log's growth
 * bounded over an indefinite simulation (docs/ARCHITECTURE.md §4, §6).
 */
const PERSISTED_EVENT_TYPES = new Set<DomainEvent["type"]>(["economy.cyclePhaseChanged"]);

const DEFAULT_STARTING_CASH = 15_000;

export interface NewGameInput {
  userEmail: string;
  slotName: string;
  companyName: string;
  industryId: string;
  startingCash?: number;
}

export interface GameSummary {
  gameSessionId: string;
  day: number;
  economy: GameState["economy"];
  companies: EngineCompany[];
}

export interface AdvanceDayResult extends GameSummary {
  events: DomainEvent[];
}

async function getOrCreateLocalUser(email: string) {
  return prisma.user.upsert({ where: { email }, update: {}, create: { email } });
}

export async function createGame(input: NewGameInput): Promise<GameSummary> {
  const user = await getOrCreateLocalUser(input.userEmail);
  const seed = randomUUID();
  const startingCash = input.startingCash ?? DEFAULT_STARTING_CASH;

  const gameSessionId = await prisma.$transaction(async (tx) => {
    // No slot-picker UI exists yet (that lands in Phase 10 — multiple save
    // slots, export/import), so the server assigns the next free index for
    // this user rather than trusting client input for it.
    const lastSlot = await tx.saveSlot.findFirst({
      where: { userId: user.id },
      orderBy: { slotIndex: "desc" },
      select: { slotIndex: true },
    });
    const nextSlotIndex = (lastSlot?.slotIndex ?? -1) + 1;

    const saveSlot = await tx.saveSlot.create({
      data: { userId: user.id, slotIndex: nextSlotIndex, name: input.slotName },
    });

    const gameSession = await tx.gameSession.create({
      data: { saveSlotId: saveSlot.id, seed, currentDay: 0 },
    });

    const company = await tx.company.create({
      data: {
        gameSessionId: gameSession.id,
        isPlayer: true,
        name: input.companyName,
        industryId: input.industryId,
        cash: startingCash,
        foundedDay: 0,
      },
    });

    const initial = createInitialState({
      seed,
      playerCompanyId: company.id,
      companyName: input.companyName,
      industryId: input.industryId,
      startingCash,
    });

    await tx.economyState.create({
      data: {
        gameSessionId: gameSession.id,
        inflationRate: initial.economy.inflationRate,
        interestRate: initial.economy.interestRate,
        unemploymentRate: initial.economy.unemploymentRate,
        cyclePhase: initial.economy.cyclePhase,
        cycleDayInPhase: initial.economy.cycleDayInPhase,
      },
    });

    return gameSession.id;
  });

  return getGameSummary(gameSessionId);
}

type GameSessionWithRelations = GameSession & {
  economy: EconomyState | null;
  companies: Company[];
};

function toEngineState(row: GameSessionWithRelations): GameState {
  if (!row.economy) {
    throw new Error(`GameSession ${row.id} is missing its EconomyState row`);
  }
  return {
    day: row.currentDay,
    rngState: row.seed,
    economy: {
      inflationRate: row.economy.inflationRate,
      interestRate: row.economy.interestRate,
      unemploymentRate: row.economy.unemploymentRate,
      cyclePhase: row.economy.cyclePhase as CyclePhase,
      cycleDayInPhase: row.economy.cycleDayInPhase,
    },
    companies: row.companies.map(
      (c): EngineCompany => ({
        id: c.id,
        isPlayer: c.isPlayer,
        aiArchetype: c.aiArchetype,
        name: c.name,
        industryId: c.industryId,
        cash: c.cash,
        brandReputation: c.brandReputation,
        foundedDay: c.foundedDay,
      }),
    ),
  };
}

async function loadGameSession(gameSessionId: string): Promise<GameSessionWithRelations> {
  return prisma.gameSession.findUniqueOrThrow({
    where: { id: gameSessionId },
    include: { economy: true, companies: true },
  });
}

export async function getGameSummary(gameSessionId: string): Promise<GameSummary> {
  const row = await loadGameSession(gameSessionId);
  const state = toEngineState(row);
  return { gameSessionId, day: state.day, economy: state.economy, companies: state.companies };
}

export async function advanceDay(
  gameSessionId: string,
  days = 1,
): Promise<AdvanceDayResult> {
  if (days < 1) throw new Error("advanceDay: days must be >= 1");

  const row = await loadGameSession(gameSessionId);
  const before = toEngineState(row);
  const { state: after, events } = advanceDays(before, days);

  await prisma.$transaction(async (tx) => {
    await tx.gameSession.update({
      where: { id: gameSessionId },
      data: { currentDay: after.day, seed: after.rngState },
    });

    await tx.economyState.update({
      where: { gameSessionId },
      data: {
        inflationRate: after.economy.inflationRate,
        interestRate: after.economy.interestRate,
        unemploymentRate: after.economy.unemploymentRate,
        cyclePhase: after.economy.cyclePhase,
        cycleDayInPhase: after.economy.cycleDayInPhase,
      },
    });

    const toPersist = events.filter((e) => PERSISTED_EVENT_TYPES.has(e.type));
    if (toPersist.length > 0) {
      await tx.eventLogEntry.createMany({
        data: toPersist.map((e) => ({
          gameSessionId,
          day: e.day,
          type: e.type,
          payload: e as unknown as object,
        })),
      });
    }
  });

  return {
    gameSessionId,
    day: after.day,
    economy: after.economy,
    companies: after.companies,
    events,
  };
}
