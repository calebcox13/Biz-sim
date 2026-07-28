// Shared finance vocabulary (docs/ARCHITECTURE.md §4/§11 Phase 2). A
// TransactionLine is the atomic unit every financial statement is built
// from — engine systems and actions emit them as DomainEvents, the server
// persists them 1:1, and buildIncomeStatement/buildCashFlowStatement (see
// statements.ts) fold them back into the statements a player reads.
//
// "revenue" and "cogs" are defined now even though nothing emits them
// until the sales system lands (Phase 4) — so the statement math already
// has the right shape and doesn't change when that phase adds real
// revenue transactions.
export type TransactionCategory =
  | "revenue"
  | "cogs"
  | "operatingExpense"
  | "payroll"
  | "employeeMistake"
  | "training"
  | "depreciation"
  | "interestExpense"
  | "taxExpense"
  | "loanProceeds"
  | "loanPrincipalRepayment"
  | "equipmentPurchase";

export interface TransactionLine {
  companyId: string;
  day: number;
  category: TransactionCategory;
  /** Always a positive magnitude — the income-statement/cash-flow amount. */
  amount: number;
  /** Signed cash effect: positive inflow, negative outflow, 0 for non-cash
   *  items (e.g. depreciation). */
  cashImpact: number;
  memo: string;
}
