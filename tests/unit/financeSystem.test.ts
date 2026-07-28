import { describe, expect, it } from "vitest";
import { createInitialState } from "@/engine/state/createInitialState";
import { advanceDays, tick } from "@/engine/pipeline";
import { takeLoan } from "@/engine/actions/takeLoan";
import { purchaseEquipment } from "@/engine/actions/purchaseEquipment";
import { buildBalanceSheet } from "@/engine/finance/statements";
import type { GameState } from "@/engine/state/types";

const COMPANY_ID = "co_test";

/** This file tests FinanceSystem mechanics in isolation. Priced this high,
 *  SalesSystem's demand rounds to 0 every day (see market/demand.ts), so
 *  revenue/cogs never enter the picture and cash only moves for the
 *  overhead/depreciation/loan effects each test actually exercises. */
const NO_DEMAND_PRICE = 1_000_000_000;

function newState(overrides: Partial<Parameters<typeof createInitialState>[0]> = {}): GameState {
  const state = createInitialState({
    seed: "finance-test",
    playerCompanyId: COMPANY_ID,
    companyName: "Test Co",
    industryId: "window-cleaning",
    startingCash: 10_000,
    ...overrides,
  });
  return {
    ...state,
    companies: state.companies.map((c) => ({ ...c, price: NO_DEMAND_PRICE })),
  };
}

function assertBalances(state: GameState, day: number) {
  const company = state.companies.find((c) => c.id === COMPANY_ID)!;
  const sheet = buildBalanceSheet(company, state.loans, state.fixedAssets, day);
  expect(sheet.totalAssets).toBeCloseTo(sheet.totalLiabilities + sheet.totalEquity, 6);
}

describe("financeSystem: daily overhead", () => {
  it("accrues dailyOverhead as a cash outflow and reduces retainedEarnings", () => {
    const state = newState();
    const overhead = state.companies[0].dailyOverhead;
    const result = tick(state);
    const company = result.state.companies[0];

    expect(company.cash).toBeCloseTo(10_000 - overhead, 6);
    expect(company.retainedEarnings).toBeCloseTo(-overhead, 6);

    const txEvents = result.events.filter(
      (e) => e.type === "finance.transactionRecorded" && e.category === "operatingExpense",
    );
    expect(txEvents).toHaveLength(1);
  });

  it("keeps the balance sheet balanced after many days of pure overhead accrual", () => {
    const state = newState();
    const result = advanceDays(state, 200);
    assertBalances(result.state, result.state.day);
  });
});

describe("financeSystem: depreciation", () => {
  it("depreciates a purchased asset daily and it shows up as a non-cash expense", () => {
    let state = newState({ startingCash: 20_000 });
    const purchase = purchaseEquipment(
      state,
      { companyId: COMPANY_ID, name: "Van", cost: 3650, usefulLifeDays: 365, day: 0 },
      "asset_1",
    );
    state = purchase.state;
    const cashAfterPurchase = state.companies[0].cash;

    const result = tick(state);
    const company = result.state.companies[0];
    const depEvent = result.events.find((e) => e.type === "finance.transactionRecorded" && e.category === "depreciation");

    expect(depEvent).toBeDefined();
    if (depEvent?.type === "finance.transactionRecorded") {
      expect(depEvent.amount).toBeCloseTo(10, 6);
      expect(depEvent.cashImpact).toBe(0);
    }
    // Depreciation is non-cash: only overhead should have moved cash this tick.
    expect(company.cash).toBeCloseTo(cashAfterPurchase - company.dailyOverhead, 6);
  });
});

describe("financeSystem: loan servicing", () => {
  it("amortizes a loan to fully paid off by termDays and emits finance.loanPaidOff", () => {
    let state = newState({ startingCash: 5000 });
    const { state: withLoan } = takeLoan(
      state,
      { companyId: COMPANY_ID, amount: 5000, annualRate: 0.08, termDays: 100, day: 0 },
      "loan_1",
    );
    state = withLoan;

    const result = advanceDays(state, 100);
    const loan = result.state.loans.find((l) => l.id === "loan_1")!;

    expect(loan.status).toBe("paidOff");
    expect(loan.remainingPrincipal).toBeCloseTo(0, 2);

    const paidOffEvents = result.events.filter((e) => e.type === "finance.loanPaidOff");
    expect(paidOffEvents).toHaveLength(1);
  });

  it("stops charging interest/principal once a loan is paid off", () => {
    let state = newState({ startingCash: 5000 });
    const { state: withLoan } = takeLoan(
      state,
      { companyId: COMPANY_ID, amount: 1000, annualRate: 0.05, termDays: 10, day: 0 },
      "loan_1",
    );
    state = withLoan;

    const afterPayoff = advanceDays(state, 10).state;
    const cashAtPayoff = afterPayoff.companies[0].cash;

    const oneMoreDay = tick(afterPayoff);
    const interestEvents = oneMoreDay.events.filter(
      (e) => e.type === "finance.transactionRecorded" && e.category === "interestExpense",
    );
    expect(interestEvents).toHaveLength(0);
    // Only overhead should move cash now that the loan is retired.
    expect(oneMoreDay.state.companies[0].cash).toBeCloseTo(
      cashAtPayoff - afterPayoff.companies[0].dailyOverhead,
      6,
    );
  });
});

describe("financeSystem: balance sheet invariant", () => {
  it("stays balanced through a long, mixed sequence of actions and ticks", () => {
    let state = newState({ startingCash: 50_000 });

    state = advanceDays(state, 10).state;
    state = takeLoan(
      state,
      { companyId: COMPANY_ID, amount: 20_000, annualRate: 0.07, termDays: 500, day: state.day },
      "loan_1",
    ).state;
    state = advanceDays(state, 15).state;
    state = purchaseEquipment(
      state,
      { companyId: COMPANY_ID, name: "Equipment A", cost: 8000, usefulLifeDays: 800, day: state.day },
      "asset_1",
    ).state;
    state = advanceDays(state, 40).state;
    state = takeLoan(
      state,
      { companyId: COMPANY_ID, amount: 5000, annualRate: 0.1, termDays: 60, day: state.day },
      "loan_2",
    ).state;
    state = advanceDays(state, 100).state; // long enough for loan_2 to fully amortize

    assertBalances(state, state.day);

    // loan_2 should be fully paid off by now (60-day term).
    const loan2 = state.loans.find((l) => l.id === "loan_2")!;
    expect(loan2.status).toBe("paidOff");
  });
});
