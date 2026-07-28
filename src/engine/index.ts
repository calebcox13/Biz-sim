// Public engine API surface — the only module the server layer should
// import from. Internal system/data modules are implementation detail.

export type {
  GameState,
  EconomyState,
  Company,
  CyclePhase,
  Loan,
  LoanStatus,
  FixedAsset,
  Employee,
  EmployeeStatus,
  PersonalityArchetype,
} from "@/engine/state/types";
export type { DomainEvent } from "@/engine/events/types";
export { createInitialState, DEFAULT_ECONOMY } from "@/engine/state/createInitialState";
export type { NewGameOptions } from "@/engine/state/createInitialState";
export { tick, advanceDays } from "@/engine/pipeline";
export type { TickResult } from "@/engine/pipeline";
export { createRng } from "@/engine/rng/seededRng";
export type { SeededRng } from "@/engine/rng/seededRng";

export type { TransactionCategory, TransactionLine } from "@/engine/finance/types";
export {
  computeDailyLoanPayment,
  computeLoanOfferRate,
  SMALL_BUSINESS_RISK_SPREAD,
} from "@/engine/finance/amortization";
export {
  buildIncomeStatement,
  buildBalanceSheet,
  buildCashFlowStatement,
} from "@/engine/finance/statements";
export type { IncomeStatement, BalanceSheet, CashFlowStatement } from "@/engine/finance/statements";

export { takeLoan } from "@/engine/actions/takeLoan";
export type { TakeLoanInput } from "@/engine/actions/takeLoan";
export { purchaseEquipment } from "@/engine/actions/purchaseEquipment";
export type { PurchaseEquipmentInput } from "@/engine/actions/purchaseEquipment";
export { hireEmployee } from "@/engine/actions/hireEmployee";
export type { HireEmployeeInput } from "@/engine/actions/hireEmployee";
export { fireEmployee } from "@/engine/actions/fireEmployee";
export type { FireEmployeeInput } from "@/engine/actions/fireEmployee";
export { giveRaise } from "@/engine/actions/giveRaise";
export type { GiveRaiseInput } from "@/engine/actions/giveRaise";
export { promoteEmployee } from "@/engine/actions/promoteEmployee";
export type { PromoteEmployeeInput } from "@/engine/actions/promoteEmployee";
export { trainEmployee } from "@/engine/actions/trainEmployee";
export type { TrainEmployeeInput } from "@/engine/actions/trainEmployee";
export { setPrice } from "@/engine/actions/setPrice";
export type { SetPriceInput } from "@/engine/actions/setPrice";
export type { ActionResult } from "@/engine/actions/types";

export { generateCandidatePool } from "@/engine/labor/candidates";
export type { CandidateProfile } from "@/engine/labor/candidates";

export {
  INDUSTRY_OPTIONS,
  getBaseDailyOverhead,
  getReferencePrice,
  getBaseCogsRatio,
} from "@/engine/data/industries";
export type { IndustryOption } from "@/engine/data/industries";

export { SEGMENT_ARCHETYPES, BASE_ADDRESSABLE_POPULATION, segmentReferencePrice } from "@/engine/market/segments";
export type { CustomerSegment } from "@/engine/market/segments";
export {
  computeCompanyQuality,
  computeCapacity,
  computeConversionProbability,
  computeSatisfaction,
  estimateSegmentDemand,
} from "@/engine/market/demand";
export type { SegmentDemandEstimate } from "@/engine/market/demand";
export { ratingFromSatisfaction, generateReview } from "@/engine/market/reviews";
export type { ReviewRating, GeneratedReview } from "@/engine/market/reviews";
