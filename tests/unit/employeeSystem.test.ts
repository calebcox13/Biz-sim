import { describe, expect, it } from "vitest";
import { createInitialState } from "@/engine/state/createInitialState";
import { advanceDays, tick } from "@/engine/pipeline";
import { hireEmployee } from "@/engine/actions/hireEmployee";
import { takeLoan } from "@/engine/actions/takeLoan";
import { buildBalanceSheet } from "@/engine/finance/statements";
import type { CandidateProfile } from "@/engine/labor/candidates";
import type { Employee, GameState } from "@/engine/state/types";

const COMPANY_ID = "co_test";

/** This file tests EmployeeSystem mechanics in isolation. Priced this
 *  high, SalesSystem's demand rounds to 0 every day (see
 *  market/demand.ts), so revenue/cogs never enter the picture. */
const NO_DEMAND_PRICE = 1_000_000_000;

function newState(startingCash = 100_000): GameState {
  const state = createInitialState({
    seed: "employee-system-test",
    playerCompanyId: COMPANY_ID,
    companyName: "Test Co",
    industryId: "window-cleaning",
    startingCash,
  });
  return {
    ...state,
    companies: state.companies.map((c) => ({ ...c, price: NO_DEMAND_PRICE })),
  };
}

function candidate(overrides: Partial<CandidateProfile> = {}): CandidateProfile {
  return {
    name: "Jordan Rivera",
    role: "Technician",
    skill: 55,
    personality: "steady",
    ambition: 40,
    reliability: 70,
    wageExpectation: 100,
    ...overrides,
  };
}

function hireWithId(
  state: GameState,
  id: string,
  wage: number,
  cand: CandidateProfile,
): GameState {
  return hireEmployee(state, { companyId: COMPANY_ID, candidate: cand, offeredWage: wage, day: 0 }, id)
    .state;
}

function findEmployee(state: GameState, id: string): Employee {
  const employee = state.employees.find((e) => e.id === id);
  if (!employee) throw new Error(`employee ${id} not found`);
  return employee;
}

describe("employeeSystem: payroll", () => {
  it("accrues total active wages as a daily cash outflow", () => {
    let state = newState();
    state = hireWithId(state, "emp_1", 100, candidate({ wageExpectation: 100 }));
    state = hireWithId(state, "emp_2", 150, candidate({ wageExpectation: 150 }));
    const overhead = state.companies[0].dailyOverhead;
    const cashBefore = state.companies[0].cash;

    const result = tick(state);

    const payrollEvent = result.events.find(
      (e) => e.type === "finance.transactionRecorded" && e.category === "payroll",
    );
    expect(payrollEvent).toMatchObject({ amount: 250 });
    expect(result.state.companies[0].cash).toBeCloseTo(cashBefore - overhead - 250, 6);
  });

  it("stops paying an employee once they resign or are fired", () => {
    let state = newState();
    state = hireWithId(state, "emp_1", 100, candidate({ wageExpectation: 100 }));
    state = {
      ...state,
      employees: state.employees.map((e) => (e.id === "emp_1" ? { ...e, status: "fired" } : e)),
    };

    const result = tick(state);
    const payrollEvent = result.events.find(
      (e) => e.type === "finance.transactionRecorded" && e.category === "payroll",
    );
    expect(payrollEvent).toBeUndefined();
  });
});

describe("employeeSystem: skill growth", () => {
  it("skill increases over time from learning-by-doing", () => {
    let state = newState();
    state = hireWithId(state, "emp_1", 100, candidate({ wageExpectation: 100, skill: 40 }));
    const before = findEmployee(state, "emp_1").skill;

    state = advanceDays(state, 200).state;
    const after = findEmployee(state, "emp_1").skill;

    expect(after).toBeGreaterThan(before);
  });
});

describe("employeeSystem: pay satisfaction drives stress/happiness direction", () => {
  it("an underpaid employee trends toward higher stress than a fairly paid one", () => {
    // hireEmployee rejects offers well below expectation (candidates won't
    // accept a lowball offer), so both hires must clear that bar at day 0.
    // "underpaid" is hired right at the acceptance floor and never raised,
    // so as wageExpectation drifts upward with inflation/tenure, their pay
    // gap turns increasingly negative — "fair" is hired well above
    // expectation and stays comfortably positive throughout.
    let state = newState();
    state = hireWithId(state, "fair", 220, candidate({ name: "Fair Co", wageExpectation: 150 }));
    state = hireWithId(
      state,
      "underpaid",
      136, // 150 * 0.9067, just above the 0.9 acceptance floor
      candidate({ name: "Underpaid Co", wageExpectation: 150 }),
    );

    state = advanceDays(state, 120).state;

    const fair = findEmployee(state, "fair");
    const underpaid = findEmployee(state, "underpaid");

    expect(underpaid.stress).toBeGreaterThan(fair.stress);
    expect(underpaid.happiness).toBeLessThan(fair.happiness);
  });
});

describe("employeeSystem: mistakes are more frequent for low-reliability employees", () => {
  it("counts more mistake events for an unreliable employee than a reliable one over a long run", () => {
    let state = newState();
    state = hireWithId(
      state,
      "reliable",
      120,
      candidate({ name: "Reliable Co", wageExpectation: 120, reliability: 95 }),
    );
    state = hireWithId(
      state,
      "unreliable",
      120,
      candidate({ name: "Unreliable Co", wageExpectation: 120, reliability: 15 }),
    );

    const result = advanceDays(state, 500);
    const mistakes = result.events.filter((e) => e.type === "employee.mistakeMade");
    const reliableMistakes = mistakes.filter((e) => e.employeeId === "reliable").length;
    const unreliableMistakes = mistakes.filter((e) => e.employeeId === "unreliable").length;

    expect(unreliableMistakes).toBeGreaterThan(reliableMistakes);
  });
});

describe("employeeSystem: resignation risk", () => {
  it("a fairly paid, freshly hired employee is not a meaningful flight risk", () => {
    // Regression test: resignation pressure used to reference a "happy"
    // baseline of 60 for both happiness and loyalty, but a brand new hire
    // starts at loyalty 40 (see STARTING_LOYALTY in actions/hireEmployee.ts)
    // — that alone produced a ~20%+ chance of resigning within their first
    // month even when paid exactly what they asked for. It shouldn't.
    let state = newState();
    state = hireWithId(state, "content", 150, candidate({ wageExpectation: 150, personality: "steady" }));

    const result = advanceDays(state, 60);
    const resigned = result.events.some(
      (e) => e.type === "employee.resigned" && e.employeeId === "content",
    );
    expect(resigned).toBe(false);
  });

  it("a chronically underpaid, low-loyalty-trending employee resigns within a long enough horizon", () => {
    let state = newState();
    // Hired right at the acceptance floor and never raised — as
    // wageExpectation drifts upward over a long horizon, the pay gap
    // worsens and resignation risk accumulates.
    state = hireWithId(
      state,
      "miserable",
      182, // 200 * 0.91, just above the 0.9 acceptance floor
      candidate({ name: "Miserable Co", wageExpectation: 200, personality: "restless" }),
    );

    const result = advanceDays(state, 2000);
    const resigned = result.events.some(
      (e) => e.type === "employee.resigned" && e.employeeId === "miserable",
    );
    expect(resigned).toBe(true);
  });
});

describe("employeeSystem: balance sheet stays balanced with employees in the mix", () => {
  it("Assets = Liabilities + Equity through hiring, payroll, mistakes, and loans", () => {
    let state = newState();
    state = hireWithId(state, "emp_1", 100, candidate({ wageExpectation: 100 }));
    state = advanceDays(state, 10).state;
    state = hireWithId(
      state,
      "emp_2",
      140,
      candidate({ name: "Second Hire", wageExpectation: 140, reliability: 20 }),
    );
    state = takeLoan(
      state,
      { companyId: COMPANY_ID, amount: 10_000, annualRate: 0.08, termDays: 300, day: state.day },
      "loan_1",
    ).state;
    state = advanceDays(state, 300).state;

    const company = state.companies[0];
    const sheet = buildBalanceSheet(company, state.loans, state.fixedAssets, state.day);
    expect(sheet.totalAssets).toBeCloseTo(sheet.totalLiabilities + sheet.totalEquity, 5);
  });
});
