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
  /** Equity contributed at founding (starting cash). Constant unless a
   *  future capital raise adds to it — see docs/ARCHITECTURE.md §9. */
  paidInCapital: number;
  /** Cumulative net income, i.e. the equity plug for the balance sheet to
   *  balance (Assets = Liabilities + paidInCapital + retainedEarnings). */
  retainedEarnings: number;
  /** Recurring daily overhead (rent/utilities/insurance placeholder,
   *  industry-driven) accrued by FinanceSystem. */
  dailyOverhead: number;
  /** Price for the company's one generic offering (see engine/market) —
   *  player-set via actions/setPrice, defaults to the industry's
   *  referencePrice at founding. */
  price: number;
}

export type LoanStatus = "active" | "paidOff";

export interface Loan {
  id: string;
  companyId: string;
  principal: number;
  remainingPrincipal: number;
  /** Fixed annual rate at origination (economy.interestRate + a risk
   *  spread at the time the loan was taken — see engine/actions/takeLoan). */
  annualRate: number;
  /** Fixed daily payment, amortized so the loan reaches zero at termDays. */
  dailyPayment: number;
  startDay: number;
  termDays: number;
  status: LoanStatus;
}

export interface FixedAsset {
  id: string;
  companyId: string;
  name: string;
  cost: number;
  salvageValue: number;
  purchaseDay: number;
  usefulLifeDays: number;
  /** Straight-line depreciated; stops accruing once this reaches
   *  cost - salvageValue. */
  accumulatedDepreciation: number;
}

export type EmployeeStatus = "active" | "resigned" | "fired";

/** Small, data-driven behavior modifiers (see systems/employeeSystem.ts) —
 *  not a full Big-Five model, just enough variety that employees don't all
 *  behave identically. Relationships/career-goal modeling (docs/
 *  ARCHITECTURE.md §3) stays out of scope until a later phase. */
export type PersonalityArchetype = "diligent" | "ambitious" | "sociable" | "steady" | "restless";

export interface Employee {
  id: string;
  companyId: string;
  name: string;
  role: string;
  skill: number; // 0..100, aggregate proficiency (per-skill breakdown arrives with Phase 11 IndustryDefinition)
  experienceDays: number;
  personality: PersonalityArchetype;
  ambition: number; // 0..100
  reliability: number; // 0..100, inversely drives mistake probability
  happiness: number; // 0..100
  stress: number; // 0..100
  burnout: number; // 0..100
  loyalty: number; // 0..100, drives resistance to resigning
  wage: number; // daily wage, accrued as payroll by FinanceSystem
  wageExpectation: number; // daily; drifts with inflation, tenure/skill growth, and labor-market tightness
  hiredDay: number;
  status: EmployeeStatus;
}

export interface GameState {
  day: number;
  /** Serialized SeededRng state — snapshotted every tick so a resumed save
   *  continues the same random stream rather than replaying from scratch. */
  rngState: string;
  economy: EconomyState;
  companies: Company[];
  loans: Loan[];
  fixedAssets: FixedAsset[];
  employees: Employee[];
}
