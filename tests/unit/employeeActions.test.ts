import { describe, expect, it } from "vitest";
import { createInitialState } from "@/engine/state/createInitialState";
import { hireEmployee } from "@/engine/actions/hireEmployee";
import { fireEmployee } from "@/engine/actions/fireEmployee";
import { giveRaise } from "@/engine/actions/giveRaise";
import { promoteEmployee } from "@/engine/actions/promoteEmployee";
import { trainEmployee } from "@/engine/actions/trainEmployee";
import type { CandidateProfile } from "@/engine/labor/candidates";
import type { GameState } from "@/engine/state/types";

const COMPANY_ID = "co_test";

function newState(startingCash = 10_000): GameState {
  return createInitialState({
    seed: "employee-actions-test",
    playerCompanyId: COMPANY_ID,
    companyName: "Test Co",
    industryId: "window-cleaning",
    startingCash,
  });
}

function candidate(overrides: Partial<CandidateProfile> = {}): CandidateProfile {
  return {
    name: "Jordan Rivera",
    role: "Technician",
    skill: 55,
    personality: "diligent",
    ambition: 40,
    reliability: 70,
    wageExpectation: 100,
    ...overrides,
  };
}

function hire(state: GameState, wage = 100, cand = candidate()): GameState {
  return hireEmployee(state, { companyId: COMPANY_ID, candidate: cand, offeredWage: wage, day: 0 }, "emp_1")
    .state;
}

describe("hireEmployee", () => {
  it("adds an active employee with the offered wage", () => {
    const { state, events } = hireEmployee(
      newState(),
      { companyId: COMPANY_ID, candidate: candidate(), offeredWage: 110, day: 0 },
      "emp_1",
    );
    expect(state.employees).toHaveLength(1);
    expect(state.employees[0]).toMatchObject({
      id: "emp_1",
      name: "Jordan Rivera",
      wage: 110,
      status: "active",
    });
    expect(events.map((e) => e.type)).toEqual(["employee.hired"]);
  });

  it("rejects a lowball offer well under the candidate's expectation", () => {
    const state = newState();
    expect(() =>
      hireEmployee(
        state,
        { companyId: COMPANY_ID, candidate: candidate({ wageExpectation: 200 }), offeredWage: 100, day: 0 },
        "emp_1",
      ),
    ).toThrow(/expects at least/);
  });

  it("accepts an offer at or slightly under expectation (within tolerance)", () => {
    const { state } = hireEmployee(
      newState(),
      { companyId: COMPANY_ID, candidate: candidate({ wageExpectation: 100 }), offeredWage: 95, day: 0 },
      "emp_1",
    );
    expect(state.employees).toHaveLength(1);
  });

  it("does not mutate the input state", () => {
    const state = newState();
    hireEmployee(state, { companyId: COMPANY_ID, candidate: candidate(), offeredWage: 110, day: 0 }, "emp_1");
    expect(state.employees).toHaveLength(0);
  });
});

describe("fireEmployee", () => {
  it("marks the employee as fired", () => {
    const state = hire(newState());
    const { state: after, events } = fireEmployee(state, {
      companyId: COMPANY_ID,
      employeeId: "emp_1",
      day: 5,
    });
    expect(after.employees[0].status).toBe("fired");
    expect(events.map((e) => e.type)).toEqual(["employee.fired"]);
  });

  it("throws for an unknown employee", () => {
    const state = hire(newState());
    expect(() =>
      fireEmployee(state, { companyId: COMPANY_ID, employeeId: "nope", day: 5 }),
    ).toThrow();
  });

  it("throws when firing an already-fired employee", () => {
    const state = hire(newState());
    const after = fireEmployee(state, { companyId: COMPANY_ID, employeeId: "emp_1", day: 5 }).state;
    expect(() =>
      fireEmployee(after, { companyId: COMPANY_ID, employeeId: "emp_1", day: 6 }),
    ).toThrow(/not active/);
  });
});

describe("giveRaise", () => {
  it("raises wage and boosts happiness/loyalty", () => {
    const state = hire(newState(), 100);
    const before = state.employees[0];
    const { state: after } = giveRaise(state, {
      companyId: COMPANY_ID,
      employeeId: "emp_1",
      newWage: 130,
      day: 5,
    });
    const employee = after.employees[0];
    expect(employee.wage).toBe(130);
    expect(employee.wageExpectation).toBeGreaterThanOrEqual(130);
    expect(employee.happiness).toBeGreaterThan(before.happiness);
    expect(employee.loyalty).toBeGreaterThan(before.loyalty);
  });

  it("rejects a raise that isn't actually higher than current wage", () => {
    const state = hire(newState(), 100);
    expect(() =>
      giveRaise(state, { companyId: COMPANY_ID, employeeId: "emp_1", newWage: 100, day: 5 }),
    ).toThrow();
  });
});

describe("promoteEmployee", () => {
  it("updates role/wage and gives a bigger morale boost than a plain raise", () => {
    const state = hire(newState(), 100);
    const raised = giveRaise(state, {
      companyId: COMPANY_ID,
      employeeId: "emp_1",
      newWage: 130,
      day: 5,
    }).state.employees[0];

    const promoted = promoteEmployee(state, {
      companyId: COMPANY_ID,
      employeeId: "emp_1",
      newRole: "Senior Technician",
      newWage: 130,
      day: 5,
    }).state.employees[0];

    expect(promoted.role).toBe("Senior Technician");
    expect(promoted.happiness).toBeGreaterThan(raised.happiness);
    expect(promoted.skill).toBeGreaterThan(state.employees[0].skill);
  });
});

describe("trainEmployee", () => {
  it("increases skill, debits cash, and emits a training transaction", () => {
    const state = hire(newState(5000), 100);
    const before = state.employees[0];
    const { state: after, events } = trainEmployee(state, {
      companyId: COMPANY_ID,
      employeeId: "emp_1",
      cost: 300,
      day: 5,
    });
    expect(after.employees[0].skill).toBeGreaterThan(before.skill);
    expect(after.companies[0].cash).toBe(state.companies[0].cash - 300);
    const txEvent = events.find((e) => e.type === "finance.transactionRecorded");
    expect(txEvent).toMatchObject({ category: "training", amount: 300, cashImpact: -300 });
  });

  it("rejects training the company can't afford", () => {
    const state = hire(newState());
    expect(() =>
      trainEmployee(state, { companyId: COMPANY_ID, employeeId: "emp_1", cost: 999_999, day: 5 }),
    ).toThrow(/insufficient cash/);
  });
});
