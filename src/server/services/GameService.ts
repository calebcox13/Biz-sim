import { randomUUID } from "node:crypto";
import { prisma } from "@/server/db/prisma";
import {
  advanceDays,
  buildBalanceSheet,
  buildCashFlowStatement,
  buildIncomeStatement,
  computeLoanOfferRate,
  DEFAULT_ECONOMY,
  fireEmployee as applyFireEmployee,
  generateCandidatePool,
  getBaseDailyOverhead,
  getReferencePrice,
  giveRaise as applyGiveRaise,
  hireEmployee as applyHireEmployee,
  promoteEmployee as applyPromoteEmployee,
  purchaseEquipment as applyPurchaseEquipment,
  setPrice as applySetPrice,
  takeLoan as applyTakeLoan,
  trainEmployee as applyTrainEmployee,
  type BalanceSheet,
  type CandidateProfile,
  type CashFlowStatement,
  type Company as EngineCompany,
  type CyclePhase,
  type DomainEvent,
  type Employee as EngineEmployee,
  type EmployeeStatus,
  type FixedAsset as EngineFixedAsset,
  type GameState,
  type IncomeStatement,
  type Loan as EngineLoan,
  type LoanStatus,
  type PersonalityArchetype,
  type TransactionLine,
} from "@/engine";
import type {
  Company,
  EconomyState,
  Employee,
  FixedAsset,
  GameSession,
  Loan,
  Review,
  Transaction,
} from "@prisma/client";

/**
 * Event types written to EventLogEntry. Everything else is returned to the
 * caller for that one request but not persisted, keeping the log's growth
 * bounded over an indefinite simulation (docs/ARCHITECTURE.md §4, §6).
 * finance.transactionRecorded is handled separately — it always persists,
 * into Transaction, not EventLogEntry (see persistTickEffects below).
 */
const PERSISTED_EVENT_TYPES = new Set<DomainEvent["type"]>([
  "economy.cyclePhaseChanged",
  "finance.loanTaken",
  "finance.loanPaidOff",
  "finance.equipmentPurchased",
  "finance.cashNegative",
  "employee.hired",
  "employee.fired",
  "employee.resigned",
  "employee.mistakeMade",
  "employee.raiseGiven",
  "employee.raiseRequested",
  "employee.promoted",
  "employee.trained",
  "sales.priceChanged",
]);

const DEFAULT_STARTING_CASH = 15_000;
const DEFAULT_LOAN_TERM_DAYS = 365;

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
  loans: EngineLoan[];
  fixedAssets: EngineFixedAsset[];
  employees: EngineEmployee[];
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
  const dailyOverhead = getBaseDailyOverhead(input.industryId);
  const price = getReferencePrice(input.industryId);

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

    await tx.company.create({
      data: {
        gameSessionId: gameSession.id,
        isPlayer: true,
        name: input.companyName,
        industryId: input.industryId,
        cash: startingCash,
        foundedDay: 0,
        paidInCapital: startingCash,
        retainedEarnings: 0,
        dailyOverhead,
        price,
      },
    });

    await tx.economyState.create({
      data: {
        gameSessionId: gameSession.id,
        inflationRate: DEFAULT_ECONOMY.inflationRate,
        interestRate: DEFAULT_ECONOMY.interestRate,
        unemploymentRate: DEFAULT_ECONOMY.unemploymentRate,
        cyclePhase: DEFAULT_ECONOMY.cyclePhase,
        cycleDayInPhase: DEFAULT_ECONOMY.cycleDayInPhase,
      },
    });

    return gameSession.id;
  });

  return getGameSummary(gameSessionId);
}

type GameSessionWithRelations = GameSession & {
  economy: EconomyState | null;
  companies: (Company & { loans: Loan[]; fixedAssets: FixedAsset[]; employees: Employee[] })[];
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
        paidInCapital: c.paidInCapital,
        retainedEarnings: c.retainedEarnings,
        dailyOverhead: c.dailyOverhead,
        price: c.price,
      }),
    ),
    loans: row.companies.flatMap((c) =>
      c.loans.map(
        (l): EngineLoan => ({
          id: l.id,
          companyId: l.companyId,
          principal: l.principal,
          remainingPrincipal: l.remainingPrincipal,
          annualRate: l.annualRate,
          dailyPayment: l.dailyPayment,
          startDay: l.startDay,
          termDays: l.termDays,
          status: l.status as LoanStatus,
        }),
      ),
    ),
    fixedAssets: row.companies.flatMap((c) =>
      c.fixedAssets.map(
        (a): EngineFixedAsset => ({
          id: a.id,
          companyId: a.companyId,
          name: a.name,
          cost: a.cost,
          salvageValue: a.salvageValue,
          purchaseDay: a.purchaseDay,
          usefulLifeDays: a.usefulLifeDays,
          accumulatedDepreciation: a.accumulatedDepreciation,
        }),
      ),
    ),
    employees: row.companies.flatMap((c) => c.employees.map(toEngineEmployee)),
  };
}

function toEngineEmployee(e: Employee): EngineEmployee {
  return {
    id: e.id,
    companyId: e.companyId,
    name: e.name,
    role: e.role,
    skill: e.skill,
    experienceDays: e.experienceDays,
    personality: e.personality as PersonalityArchetype,
    ambition: e.ambition,
    reliability: e.reliability,
    happiness: e.happiness,
    stress: e.stress,
    burnout: e.burnout,
    loyalty: e.loyalty,
    wage: e.wage,
    wageExpectation: e.wageExpectation,
    hiredDay: e.hiredDay,
    status: e.status as EmployeeStatus,
  };
}

async function loadGameSession(gameSessionId: string): Promise<GameSessionWithRelations> {
  return prisma.gameSession.findUniqueOrThrow({
    where: { id: gameSessionId },
    include: {
      economy: true,
      companies: { include: { loans: true, fixedAssets: true, employees: true } },
    },
  });
}

function toSummary(gameSessionId: string, state: GameState): GameSummary {
  return {
    gameSessionId,
    day: state.day,
    economy: state.economy,
    companies: state.companies,
    loans: state.loans,
    fixedAssets: state.fixedAssets,
    employees: state.employees,
  };
}

export async function getGameSummary(gameSessionId: string): Promise<GameSummary> {
  const row = await loadGameSession(gameSessionId);
  return toSummary(gameSessionId, toEngineState(row));
}

/**
 * Persists everything a state transition (a tick or a player action)
 * produced: company scalars, loan/fixed-asset state, the finance
 * transaction ledger, and the sparse EventLogEntry subset. Shared by
 * advanceDay and the player action functions below so every mutation path
 * writes through the same rules.
 */
async function persistTransition(
  gameSessionId: string,
  before: GameState,
  after: GameState,
  events: DomainEvent[],
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.gameSession.update({
      where: { id: gameSessionId },
      data: { currentDay: after.day, seed: after.rngState },
    });

    if (before.economy !== after.economy) {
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
    }

    for (const company of after.companies) {
      const prior = before.companies.find((c) => c.id === company.id);
      if (
        prior &&
        prior.cash === company.cash &&
        prior.retainedEarnings === company.retainedEarnings &&
        prior.brandReputation === company.brandReputation &&
        prior.price === company.price
      ) {
        continue;
      }
      await tx.company.update({
        where: { id: company.id },
        data: {
          cash: company.cash,
          retainedEarnings: company.retainedEarnings,
          brandReputation: company.brandReputation,
          price: company.price,
        },
      });
    }

    const beforeLoanIds = new Set(before.loans.map((l) => l.id));
    for (const loan of after.loans) {
      if (beforeLoanIds.has(loan.id)) {
        const prior = before.loans.find((l) => l.id === loan.id)!;
        if (prior.remainingPrincipal === loan.remainingPrincipal && prior.status === loan.status) {
          continue;
        }
        await tx.loan.update({
          where: { id: loan.id },
          data: { remainingPrincipal: loan.remainingPrincipal, status: loan.status },
        });
      } else {
        await tx.loan.create({
          data: {
            id: loan.id,
            companyId: loan.companyId,
            principal: loan.principal,
            remainingPrincipal: loan.remainingPrincipal,
            annualRate: loan.annualRate,
            dailyPayment: loan.dailyPayment,
            startDay: loan.startDay,
            termDays: loan.termDays,
            status: loan.status,
          },
        });
      }
    }

    const beforeAssetIds = new Set(before.fixedAssets.map((a) => a.id));
    for (const asset of after.fixedAssets) {
      if (beforeAssetIds.has(asset.id)) {
        const prior = before.fixedAssets.find((a) => a.id === asset.id)!;
        if (prior.accumulatedDepreciation === asset.accumulatedDepreciation) continue;
        await tx.fixedAsset.update({
          where: { id: asset.id },
          data: { accumulatedDepreciation: asset.accumulatedDepreciation },
        });
      } else {
        await tx.fixedAsset.create({
          data: {
            id: asset.id,
            companyId: asset.companyId,
            name: asset.name,
            cost: asset.cost,
            salvageValue: asset.salvageValue,
            purchaseDay: asset.purchaseDay,
            usefulLifeDays: asset.usefulLifeDays,
            accumulatedDepreciation: asset.accumulatedDepreciation,
          },
        });
      }
    }

    const beforeEmployeeIds = new Set(before.employees.map((e) => e.id));
    for (const employee of after.employees) {
      if (beforeEmployeeIds.has(employee.id)) {
        const prior = before.employees.find((e) => e.id === employee.id)!;
        if (
          prior.role === employee.role &&
          prior.skill === employee.skill &&
          prior.experienceDays === employee.experienceDays &&
          prior.ambition === employee.ambition &&
          prior.reliability === employee.reliability &&
          prior.happiness === employee.happiness &&
          prior.stress === employee.stress &&
          prior.burnout === employee.burnout &&
          prior.loyalty === employee.loyalty &&
          prior.wage === employee.wage &&
          prior.wageExpectation === employee.wageExpectation &&
          prior.status === employee.status
        ) {
          continue;
        }
        await tx.employee.update({
          where: { id: employee.id },
          data: {
            role: employee.role,
            skill: employee.skill,
            experienceDays: employee.experienceDays,
            ambition: employee.ambition,
            reliability: employee.reliability,
            happiness: employee.happiness,
            stress: employee.stress,
            burnout: employee.burnout,
            loyalty: employee.loyalty,
            wage: employee.wage,
            wageExpectation: employee.wageExpectation,
            status: employee.status,
          },
        });
      } else {
        await tx.employee.create({
          data: {
            id: employee.id,
            companyId: employee.companyId,
            name: employee.name,
            role: employee.role,
            skill: employee.skill,
            experienceDays: employee.experienceDays,
            personality: employee.personality,
            ambition: employee.ambition,
            reliability: employee.reliability,
            happiness: employee.happiness,
            stress: employee.stress,
            burnout: employee.burnout,
            loyalty: employee.loyalty,
            wage: employee.wage,
            wageExpectation: employee.wageExpectation,
            hiredDay: employee.hiredDay,
            status: employee.status,
          },
        });
      }
    }

    const transactionEvents = events.filter(
      (e): e is Extract<DomainEvent, { type: "finance.transactionRecorded" }> =>
        e.type === "finance.transactionRecorded",
    );
    if (transactionEvents.length > 0) {
      await tx.transaction.createMany({
        data: transactionEvents.map((e) => ({
          companyId: e.companyId,
          day: e.day,
          category: e.category,
          amount: e.amount,
          cashImpact: e.cashImpact,
          memo: e.memo,
        })),
      });
    }

    const reviewEvents = events.filter(
      (e): e is Extract<DomainEvent, { type: "sales.reviewPosted" }> => e.type === "sales.reviewPosted",
    );
    if (reviewEvents.length > 0) {
      await tx.review.createMany({
        data: reviewEvents.map((e) => ({
          companyId: e.companyId,
          day: e.day,
          authorName: e.authorName,
          rating: e.rating,
          text: e.text,
        })),
      });
    }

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
}

export async function advanceDay(gameSessionId: string, days = 1): Promise<AdvanceDayResult> {
  if (days < 1) throw new Error("advanceDay: days must be >= 1");

  const row = await loadGameSession(gameSessionId);
  const before = toEngineState(row);
  const { state: after, events } = advanceDays(before, days);

  await persistTransition(gameSessionId, before, after, events);

  return { ...toSummary(gameSessionId, after), events };
}

export interface TakeLoanInput {
  gameSessionId: string;
  companyId: string;
  amount: number;
  termDays?: number;
}

export async function takeLoan(input: TakeLoanInput): Promise<AdvanceDayResult> {
  const row = await loadGameSession(input.gameSessionId);
  const before = toEngineState(row);
  const annualRate = computeLoanOfferRate(before.economy.interestRate);

  const { state: after, events } = applyTakeLoan(
    before,
    {
      companyId: input.companyId,
      amount: input.amount,
      annualRate,
      termDays: input.termDays ?? DEFAULT_LOAN_TERM_DAYS,
      day: before.day,
    },
    randomUUID(),
  );

  await persistTransition(input.gameSessionId, before, after, events);
  return { ...toSummary(input.gameSessionId, after), events };
}

export interface BuyEquipmentInput {
  gameSessionId: string;
  companyId: string;
  name: string;
  cost: number;
  usefulLifeDays: number;
  salvageValue?: number;
}

export async function buyEquipment(input: BuyEquipmentInput): Promise<AdvanceDayResult> {
  const row = await loadGameSession(input.gameSessionId);
  const before = toEngineState(row);

  const { state: after, events } = applyPurchaseEquipment(
    before,
    {
      companyId: input.companyId,
      name: input.name,
      cost: input.cost,
      usefulLifeDays: input.usefulLifeDays,
      salvageValue: input.salvageValue,
      day: before.day,
    },
    randomUUID(),
  );

  await persistTransition(input.gameSessionId, before, after, events);
  return { ...toSummary(input.gameSessionId, after), events };
}

const DEFAULT_CANDIDATE_POOL_SIZE = 5;

/** Deterministic from current state — never mutates anything (docs/
 *  engine/labor/candidates.ts). Safe to call as often as the player wants
 *  to "check the job market"; the pool only changes when the day advances. */
export async function getCandidatePool(
  gameSessionId: string,
  role: string,
  count = DEFAULT_CANDIDATE_POOL_SIZE,
): Promise<CandidateProfile[]> {
  const row = await loadGameSession(gameSessionId);
  const state = toEngineState(row);
  return generateCandidatePool(state, role, count);
}

export interface HireEmployeeServiceInput {
  gameSessionId: string;
  companyId: string;
  candidate: CandidateProfile;
  offeredWage: number;
}

export async function hireEmployee(input: HireEmployeeServiceInput): Promise<AdvanceDayResult> {
  const row = await loadGameSession(input.gameSessionId);
  const before = toEngineState(row);

  const { state: after, events } = applyHireEmployee(
    before,
    {
      companyId: input.companyId,
      candidate: input.candidate,
      offeredWage: input.offeredWage,
      day: before.day,
    },
    randomUUID(),
  );

  await persistTransition(input.gameSessionId, before, after, events);
  return { ...toSummary(input.gameSessionId, after), events };
}

export interface FireEmployeeServiceInput {
  gameSessionId: string;
  companyId: string;
  employeeId: string;
}

export async function fireEmployee(input: FireEmployeeServiceInput): Promise<AdvanceDayResult> {
  const row = await loadGameSession(input.gameSessionId);
  const before = toEngineState(row);

  const { state: after, events } = applyFireEmployee(before, {
    companyId: input.companyId,
    employeeId: input.employeeId,
    day: before.day,
  });

  await persistTransition(input.gameSessionId, before, after, events);
  return { ...toSummary(input.gameSessionId, after), events };
}

export interface GiveRaiseServiceInput {
  gameSessionId: string;
  companyId: string;
  employeeId: string;
  newWage: number;
}

export async function giveRaise(input: GiveRaiseServiceInput): Promise<AdvanceDayResult> {
  const row = await loadGameSession(input.gameSessionId);
  const before = toEngineState(row);

  const { state: after, events } = applyGiveRaise(before, {
    companyId: input.companyId,
    employeeId: input.employeeId,
    newWage: input.newWage,
    day: before.day,
  });

  await persistTransition(input.gameSessionId, before, after, events);
  return { ...toSummary(input.gameSessionId, after), events };
}

export interface PromoteEmployeeServiceInput {
  gameSessionId: string;
  companyId: string;
  employeeId: string;
  newRole: string;
  newWage: number;
}

export async function promoteEmployee(input: PromoteEmployeeServiceInput): Promise<AdvanceDayResult> {
  const row = await loadGameSession(input.gameSessionId);
  const before = toEngineState(row);

  const { state: after, events } = applyPromoteEmployee(before, {
    companyId: input.companyId,
    employeeId: input.employeeId,
    newRole: input.newRole,
    newWage: input.newWage,
    day: before.day,
  });

  await persistTransition(input.gameSessionId, before, after, events);
  return { ...toSummary(input.gameSessionId, after), events };
}

export interface TrainEmployeeServiceInput {
  gameSessionId: string;
  companyId: string;
  employeeId: string;
  cost: number;
}

export async function trainEmployee(input: TrainEmployeeServiceInput): Promise<AdvanceDayResult> {
  const row = await loadGameSession(input.gameSessionId);
  const before = toEngineState(row);

  const { state: after, events } = applyTrainEmployee(before, {
    companyId: input.companyId,
    employeeId: input.employeeId,
    cost: input.cost,
    day: before.day,
  });

  await persistTransition(input.gameSessionId, before, after, events);
  return { ...toSummary(input.gameSessionId, after), events };
}

export interface SetPriceServiceInput {
  gameSessionId: string;
  companyId: string;
  newPrice: number;
}

export async function setPrice(input: SetPriceServiceInput): Promise<AdvanceDayResult> {
  const row = await loadGameSession(input.gameSessionId);
  const before = toEngineState(row);

  const { state: after, events } = applySetPrice(before, {
    companyId: input.companyId,
    newPrice: input.newPrice,
    day: before.day,
  });

  await persistTransition(input.gameSessionId, before, after, events);
  return { ...toSummary(input.gameSessionId, after), events };
}

export interface ReviewDTO {
  id: string;
  companyId: string;
  day: number;
  authorName: string;
  rating: number;
  text: string;
}

function toReviewDTO(row: Review): ReviewDTO {
  return {
    id: row.id,
    companyId: row.companyId,
    day: row.day,
    authorName: row.authorName,
    rating: row.rating,
    text: row.text,
  };
}

const DEFAULT_REVIEW_LIMIT = 20;

export async function getReviews(companyId: string, limit = DEFAULT_REVIEW_LIMIT): Promise<ReviewDTO[]> {
  const rows = await prisma.review.findMany({
    where: { companyId },
    orderBy: { day: "desc" },
    take: limit,
  });
  return rows.map(toReviewDTO);
}

function toTransactionLine(row: Transaction): TransactionLine {
  return {
    companyId: row.companyId,
    day: row.day,
    category: row.category as TransactionLine["category"],
    amount: row.amount,
    cashImpact: row.cashImpact,
    memo: row.memo,
  };
}

export async function getIncomeStatement(
  companyId: string,
  periodStartDay: number,
  periodEndDay: number,
): Promise<IncomeStatement> {
  const rows = await prisma.transaction.findMany({
    where: { companyId, day: { gte: periodStartDay, lte: periodEndDay } },
  });
  return buildIncomeStatement(companyId, rows.map(toTransactionLine), periodStartDay, periodEndDay);
}

export async function getCashFlowStatement(
  companyId: string,
  periodStartDay: number,
  periodEndDay: number,
): Promise<CashFlowStatement> {
  const rows = await prisma.transaction.findMany({
    where: { companyId, day: { gte: periodStartDay, lte: periodEndDay } },
  });
  return buildCashFlowStatement(companyId, rows.map(toTransactionLine), periodStartDay, periodEndDay);
}

export async function getBalanceSheet(companyId: string): Promise<BalanceSheet> {
  const company = await prisma.company.findUniqueOrThrow({
    where: { id: companyId },
    include: { loans: true, fixedAssets: true },
  });

  const engineCompany: EngineCompany = {
    id: company.id,
    isPlayer: company.isPlayer,
    aiArchetype: company.aiArchetype,
    name: company.name,
    industryId: company.industryId,
    cash: company.cash,
    brandReputation: company.brandReputation,
    foundedDay: company.foundedDay,
    paidInCapital: company.paidInCapital,
    retainedEarnings: company.retainedEarnings,
    dailyOverhead: company.dailyOverhead,
    price: company.price,
  };

  const loans: EngineLoan[] = company.loans.map((l) => ({
    id: l.id,
    companyId: l.companyId,
    principal: l.principal,
    remainingPrincipal: l.remainingPrincipal,
    annualRate: l.annualRate,
    dailyPayment: l.dailyPayment,
    startDay: l.startDay,
    termDays: l.termDays,
    status: l.status as LoanStatus,
  }));

  const fixedAssets: EngineFixedAsset[] = company.fixedAssets.map((a) => ({
    id: a.id,
    companyId: a.companyId,
    name: a.name,
    cost: a.cost,
    salvageValue: a.salvageValue,
    purchaseDay: a.purchaseDay,
    usefulLifeDays: a.usefulLifeDays,
    accumulatedDepreciation: a.accumulatedDepreciation,
  }));

  const gameSession = await prisma.gameSession.findFirstOrThrow({
    where: { companies: { some: { id: companyId } } },
    select: { currentDay: true },
  });

  return buildBalanceSheet(engineCompany, loans, fixedAssets, gameSession.currentDay);
}

/** Cheap ownership check so a client can't read one game's financials by
 *  passing a companyId that belongs to a different game session. */
export async function assertCompanyInSession(gameSessionId: string, companyId: string): Promise<void> {
  const company = await prisma.company.findUniqueOrThrow({
    where: { id: companyId },
    select: { gameSessionId: true },
  });
  if (company.gameSessionId !== gameSessionId) {
    throw new Error(`Company ${companyId} does not belong to game session ${gameSessionId}`);
  }
}
