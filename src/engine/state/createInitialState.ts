import type { EconomyState, GameState } from "@/engine/state/types";
import { getBaseDailyOverhead, getReferencePrice } from "@/engine/data/industries";

/** Day-0 macro state every new save starts from. Exported so the server
 *  layer can seed EconomyState without constructing a throwaway company. */
export const DEFAULT_ECONOMY: EconomyState = {
  inflationRate: 0.025,
  interestRate: 0.035,
  unemploymentRate: 0.045,
  cyclePhase: "expansion",
  cycleDayInPhase: 0,
};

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
    // Spread into a fresh object — DEFAULT_ECONOMY is a shared module-level
    // constant, and every system treats state as immutable, only ever
    // replacing it with a new object. Returning the shared reference here
    // would let one save's in-place mutation (accidental or otherwise)
    // leak into every other save built from the same default.
    economy: { ...DEFAULT_ECONOMY },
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
        paidInCapital: options.startingCash,
        retainedEarnings: 0,
        dailyOverhead: getBaseDailyOverhead(options.industryId),
        price: getReferencePrice(options.industryId),
      },
    ],
    loans: [],
    fixedAssets: [],
    employees: [],
  };
}
