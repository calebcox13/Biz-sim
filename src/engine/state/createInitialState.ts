import type { GameState } from "@/engine/state/types";

export interface NewGameOptions {
  /** Fresh random seed for this save's RNG stream. */
  seed: string;
  /** DB id already assigned to the player's Company row. */
  playerCompanyId: string;
  companyName: string;
  industryId: string;
  startingCash: number;
}

/** Builds day-0 GameState for a brand new save. */
export function createInitialState(options: NewGameOptions): GameState {
  return {
    day: 0,
    rngState: options.seed,
    economy: {
      inflationRate: 0.025,
      interestRate: 0.035,
      unemploymentRate: 0.045,
      cyclePhase: "expansion",
      cycleDayInPhase: 0,
    },
    companies: [
      {
        id: options.playerCompanyId,
        isPlayer: true,
        aiArchetype: null,
        name: options.companyName,
        industryId: options.industryId,
        cash: options.startingCash,
        brandReputation: 50,
        foundedDay: 0,
      },
    ],
  };
}
