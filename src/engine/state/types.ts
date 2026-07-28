// Core simulation state types. Plain data only — no framework or Prisma
// imports here (see docs/ARCHITECTURE.md §2, the engine/server/UI
// dependency direction). Grows one phase at a time alongside the schema.

export type CyclePhase = "expansion" | "peak" | "recession" | "trough";

export interface EconomyState {
  inflationRate: number; // annualized, e.g. 0.03 = 3%
  interestRate: number; // central-bank-style base rate, annualized
  unemploymentRate: number; // 0..1
  cyclePhase: CyclePhase;
  /** Days spent in the current phase; drives transition probability. */
  cycleDayInPhase: number;
}

export interface Company {
  id: string;
  isPlayer: boolean;
  aiArchetype: string | null;
  name: string;
  industryId: string;
  cash: number;
  brandReputation: number; // 0..100
  foundedDay: number;
}

export interface GameState {
  day: number;
  /** Serialized SeededRng state — snapshotted every tick so a resumed save
   *  continues the same random stream rather than replaying from scratch. */
  rngState: string;
  economy: EconomyState;
  companies: Company[];
}
