// FinanceSystem: daily overhead accrual, straight-line depreciation, loan
// servicing (interest/principal split via the amortization schedule fixed
// at origination), and flat-rate tax on the day's full pretax income. Runs
// last (after EconomySystem, EmployeeSystem, SalesSystem) so every other
// tick-based system's revenue/expense transactions are already in
// `eventsSoFar` when tax is computed for the day (docs/ARCHITECTURE.md §5
// pipeline order).
//
// Tax only counts *tick-based* accruals (its own overhead/depreciation/
// interest, plus revenue/cogs/payroll/employeeMistake read from
// eventsSoFar). Player actions that happen between ticks (equipment
// purchases, training, loan originations) aren't folded into that day's
// tax calc — same simplification already made for equipment purchases in
// Phase 2. The income statement still reports them correctly as period
// expenses; only the same-day tax accrual treats them as outside its scope.

import type { Company, FixedAsset, GameState, Loan, LoanStatus } from "@/engine/state/types";
import type { DomainEvent } from "@/engine/events/types";
import type { TransactionCategory } from "@/engine/finance/types";
import { dailyStraightLineDepreciation } from "@/engine/finance/depreciation";
import { transactionEvent } from "@/engine/finance/transactionEvent";
import type { System } from "@/engine/systems/types";

const CORPORATE_TAX_RATE = 0.21;
/** Below this remaining balance, treat the loan as fully repaid (floating
 *  point noise from repeated interest/principal splits). */
const LOAN_PAID_OFF_EPSILON = 0.005;

function sumEventAmounts(
  eventsSoFar: readonly DomainEvent[],
  companyId: string,
  categories: readonly TransactionCategory[],
): number {
  const set = new Set(categories);
  return eventsSoFar
    .filter(
      (e): e is Extract<DomainEvent, { type: "finance.transactionRecorded" }> =>
        e.type === "finance.transactionRecorded" && e.companyId === companyId && set.has(e.category),
    )
    .reduce((sum, e) => sum + e.amount, 0);
}

export const financeSystem: System = (state, ctx, _rng, eventsSoFar) => {
  const events: DomainEvent[] = [];
  const updatedAssetById = new Map<string, FixedAsset>();
  const updatedLoanById = new Map<string, Loan>();

  const companies: Company[] = state.companies.map((company) => {
    let cash = company.cash;
    let retainedEarnings = company.retainedEarnings;

    // 1. Daily overhead
    const overhead = company.dailyOverhead;
    if (overhead > 0) {
      cash -= overhead;
      retainedEarnings -= overhead;
      events.push(
        transactionEvent(ctx.day, company.id, "operatingExpense", overhead, -overhead, "Daily overhead"),
      );
    }

    // 2. Depreciation
    let totalDepreciation = 0;
    for (const asset of state.fixedAssets) {
      if (asset.companyId !== company.id) continue;
      const dep = dailyStraightLineDepreciation(asset);
      if (dep > 0) {
        totalDepreciation += dep;
        updatedAssetById.set(asset.id, {
          ...asset,
          accumulatedDepreciation: asset.accumulatedDepreciation + dep,
        });
      }
    }
    if (totalDepreciation > 0) {
      retainedEarnings -= totalDepreciation;
      events.push(
        transactionEvent(ctx.day, company.id, "depreciation", totalDepreciation, 0, "Depreciation"),
      );
    }

    // 3. Loan service (interest/principal split at the fixed amortized payment)
    let totalInterest = 0;
    for (const loan of state.loans) {
      if (loan.companyId !== company.id || loan.status !== "active") continue;

      const dailyRate = loan.annualRate / 365;
      const interestPortion = loan.remainingPrincipal * dailyRate;
      const principalPortion = Math.max(
        0,
        Math.min(loan.dailyPayment - interestPortion, loan.remainingPrincipal),
      );

      const remainingPrincipal = Math.max(0, loan.remainingPrincipal - principalPortion);
      const status: LoanStatus = remainingPrincipal <= LOAN_PAID_OFF_EPSILON ? "paidOff" : "active";

      cash -= interestPortion + principalPortion;
      totalInterest += interestPortion;
      updatedLoanById.set(loan.id, { ...loan, remainingPrincipal, status });

      if (interestPortion > 0) {
        events.push(
          transactionEvent(
            ctx.day,
            company.id,
            "interestExpense",
            interestPortion,
            -interestPortion,
            `Interest on loan ${loan.id}`,
          ),
        );
      }
      if (principalPortion > 0) {
        events.push(
          transactionEvent(
            ctx.day,
            company.id,
            "loanPrincipalRepayment",
            principalPortion,
            -principalPortion,
            `Principal on loan ${loan.id}`,
          ),
        );
      }
      if (status === "paidOff") {
        events.push({ type: "finance.loanPaidOff", day: ctx.day, companyId: company.id, loanId: loan.id });
      }
    }
    if (totalInterest > 0) retainedEarnings -= totalInterest;

    // 4. Tax: flat rate on positive pretax income only (no loss carryback/forward yet).
    // Revenue/COGS come from SalesSystem, payroll/employeeMistake from
    // EmployeeSystem — both ran earlier this tick.
    const revenue = sumEventAmounts(eventsSoFar, company.id, ["revenue"]);
    const cogs = sumEventAmounts(eventsSoFar, company.id, ["cogs"]);
    const priorOpex = sumEventAmounts(eventsSoFar, company.id, ["payroll", "employeeMistake"]);
    const pretaxIncome = revenue - cogs - priorOpex - overhead - totalDepreciation - totalInterest;
    if (pretaxIncome > 0) {
      const tax = pretaxIncome * CORPORATE_TAX_RATE;
      cash -= tax;
      retainedEarnings -= tax;
      events.push(transactionEvent(ctx.day, company.id, "taxExpense", tax, -tax, "Income tax"));
    }

    if (company.cash >= 0 && cash < 0) {
      events.push({ type: "finance.cashNegative", day: ctx.day, companyId: company.id, cash });
    }

    return { ...company, cash, retainedEarnings };
  });

  const fixedAssets = state.fixedAssets.map((asset) => updatedAssetById.get(asset.id) ?? asset);
  const loans = state.loans.map((loan) => updatedLoanById.get(loan.id) ?? loan);

  return { state: { ...state, companies, loans, fixedAssets } satisfies GameState, events };
};
