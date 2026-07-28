// Player action: take a loan (docs/ARCHITECTURE.md §11 Phase 2 — "Take
// loans"). Unlike tick systems, actions run on demand, outside the daily
// pipeline, but stay pure and testable the same way: (state, input) ->
// (state, events). The id is supplied by the caller (server layer),
// mirroring how createInitialState takes playerCompanyId rather than
// minting its own id.

import type { ActionResult } from "@/engine/actions/types";
import { computeDailyLoanPayment } from "@/engine/finance/amortization";
import type { GameState, Loan } from "@/engine/state/types";

export interface TakeLoanInput {
  companyId: string;
  amount: number;
  /** Fixed for the loan's life — the caller typically derives this from
   *  the current economy.interestRate plus a risk spread at origination. */
  annualRate: number;
  termDays: number;
  day: number;
}

export function takeLoan(state: GameState, input: TakeLoanInput, newLoanId: string): ActionResult {
  if (input.amount <= 0) throw new Error("takeLoan: amount must be positive");
  if (input.termDays <= 0) throw new Error("takeLoan: termDays must be positive");
  if (input.annualRate < 0) throw new Error("takeLoan: annualRate cannot be negative");

  const company = state.companies.find((c) => c.id === input.companyId);
  if (!company) throw new Error(`takeLoan: unknown company ${input.companyId}`);

  const dailyPayment = computeDailyLoanPayment(input.amount, input.annualRate, input.termDays);

  const loan: Loan = {
    id: newLoanId,
    companyId: input.companyId,
    principal: input.amount,
    remainingPrincipal: input.amount,
    annualRate: input.annualRate,
    dailyPayment,
    startDay: input.day,
    termDays: input.termDays,
    status: "active",
  };

  const companies = state.companies.map((c) =>
    c.id === company.id ? { ...c, cash: c.cash + input.amount } : c,
  );

  return {
    state: { ...state, companies, loans: [...state.loans, loan] },
    events: [
      {
        type: "finance.loanTaken",
        day: input.day,
        companyId: company.id,
        loanId: loan.id,
        principal: loan.principal,
        annualRate: loan.annualRate,
        termDays: loan.termDays,
      },
      {
        type: "finance.transactionRecorded",
        day: input.day,
        companyId: company.id,
        category: "loanProceeds",
        amount: input.amount,
        cashImpact: input.amount,
        memo: "Loan proceeds",
      },
    ],
  };
}
