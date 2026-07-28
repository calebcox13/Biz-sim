// Pure statement builders (docs/ARCHITECTURE.md §11 Phase 2). Income
// statement and cash flow statement fold a period's TransactionLines;
// the balance sheet is a snapshot derived directly from current state —
// it never needs transaction history, which is what makes it O(1)
// regardless of how long the save has been running.

import type { Company, FixedAsset, Loan } from "@/engine/state/types";
import type { TransactionCategory, TransactionLine } from "@/engine/finance/types";

export interface IncomeStatement {
  companyId: string;
  periodStartDay: number;
  periodEndDay: number;
  revenue: number;
  cogs: number;
  grossProfit: number;
  payroll: number;
  /** Overhead + employee mistakes + training spend — everything opex that
   *  isn't payroll (docs/ARCHITECTURE.md §11 Phase 3). */
  operatingExpenses: number;
  depreciation: number;
  operatingIncome: number; // EBIT
  interestExpense: number;
  pretaxIncome: number;
  taxExpense: number;
  netIncome: number;
}

export interface BalanceSheet {
  companyId: string;
  day: number;
  cash: number;
  fixedAssetsNet: number;
  totalAssets: number;
  loansPayable: number;
  totalLiabilities: number;
  paidInCapital: number;
  retainedEarnings: number;
  totalEquity: number;
}

export interface CashFlowStatement {
  companyId: string;
  periodStartDay: number;
  periodEndDay: number;
  operatingCashFlow: number;
  investingCashFlow: number;
  financingCashFlow: number;
  netCashChange: number;
}

function sumByCategory(lines: readonly TransactionLine[], category: TransactionCategory): number {
  return lines.filter((l) => l.category === category).reduce((sum, l) => sum + l.amount, 0);
}

function sumByCategories(
  lines: readonly TransactionLine[],
  categories: readonly TransactionCategory[],
): number {
  const set = new Set(categories);
  return lines.filter((l) => set.has(l.category)).reduce((sum, l) => sum + l.amount, 0);
}

/** Everything opex that isn't payroll — overhead, employee mistakes, and
 *  training spend all read as one "operating expenses" line. */
const NON_PAYROLL_OPEX_CATEGORIES: readonly TransactionCategory[] = [
  "operatingExpense",
  "employeeMistake",
  "training",
];

export function buildIncomeStatement(
  companyId: string,
  lines: readonly TransactionLine[],
  periodStartDay: number,
  periodEndDay: number,
): IncomeStatement {
  const inPeriod = lines.filter(
    (l) => l.companyId === companyId && l.day >= periodStartDay && l.day <= periodEndDay,
  );

  const revenue = sumByCategory(inPeriod, "revenue");
  const cogs = sumByCategory(inPeriod, "cogs");
  const payroll = sumByCategory(inPeriod, "payroll");
  const operatingExpenses = sumByCategories(inPeriod, NON_PAYROLL_OPEX_CATEGORIES);
  const depreciation = sumByCategory(inPeriod, "depreciation");
  const interestExpense = sumByCategory(inPeriod, "interestExpense");
  const taxExpense = sumByCategory(inPeriod, "taxExpense");

  const grossProfit = revenue - cogs;
  const operatingIncome = grossProfit - payroll - operatingExpenses - depreciation;
  const pretaxIncome = operatingIncome - interestExpense;
  const netIncome = pretaxIncome - taxExpense;

  return {
    companyId,
    periodStartDay,
    periodEndDay,
    revenue,
    cogs,
    grossProfit,
    payroll,
    operatingExpenses,
    depreciation,
    operatingIncome,
    interestExpense,
    pretaxIncome,
    taxExpense,
    netIncome,
  };
}

export function buildBalanceSheet(
  company: Company,
  loans: readonly Loan[],
  fixedAssets: readonly FixedAsset[],
  day: number,
): BalanceSheet {
  const fixedAssetsNet = fixedAssets
    .filter((a) => a.companyId === company.id)
    .reduce((sum, a) => sum + (a.cost - a.accumulatedDepreciation), 0);

  const loansPayable = loans
    .filter((l) => l.companyId === company.id && l.status === "active")
    .reduce((sum, l) => sum + l.remainingPrincipal, 0);

  const totalAssets = company.cash + fixedAssetsNet;
  const totalLiabilities = loansPayable;
  const totalEquity = company.paidInCapital + company.retainedEarnings;

  return {
    companyId: company.id,
    day,
    cash: company.cash,
    fixedAssetsNet,
    totalAssets,
    loansPayable,
    totalLiabilities,
    paidInCapital: company.paidInCapital,
    retainedEarnings: company.retainedEarnings,
    totalEquity,
  };
}

const OPERATING_CATEGORIES: readonly TransactionCategory[] = [
  "revenue",
  "cogs",
  "operatingExpense",
  "payroll",
  "employeeMistake",
  "training",
  "depreciation",
  "interestExpense",
  "taxExpense",
];
const INVESTING_CATEGORIES: readonly TransactionCategory[] = ["equipmentPurchase"];
const FINANCING_CATEGORIES: readonly TransactionCategory[] = [
  "loanProceeds",
  "loanPrincipalRepayment",
];

function sumCashImpact(lines: readonly TransactionLine[], categories: readonly TransactionCategory[]): number {
  const set = new Set(categories);
  return lines.filter((l) => set.has(l.category)).reduce((sum, l) => sum + l.cashImpact, 0);
}

export function buildCashFlowStatement(
  companyId: string,
  lines: readonly TransactionLine[],
  periodStartDay: number,
  periodEndDay: number,
): CashFlowStatement {
  const inPeriod = lines.filter(
    (l) => l.companyId === companyId && l.day >= periodStartDay && l.day <= periodEndDay,
  );

  const operatingCashFlow = sumCashImpact(inPeriod, OPERATING_CATEGORIES);
  const investingCashFlow = sumCashImpact(inPeriod, INVESTING_CATEGORIES);
  const financingCashFlow = sumCashImpact(inPeriod, FINANCING_CATEGORIES);

  return {
    companyId,
    periodStartDay,
    periodEndDay,
    operatingCashFlow,
    investingCashFlow,
    financingCashFlow,
    netCashChange: operatingCashFlow + investingCashFlow + financingCashFlow,
  };
}
