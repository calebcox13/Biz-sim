import type { ActionResult } from "@/engine/actions/types";
import { findActiveEmployee } from "@/engine/actions/employeeLookup";
import { clamp } from "@/engine/lib/math";
import type { GameState } from "@/engine/state/types";

const HAPPINESS_BOOST = 12;
const LOYALTY_BOOST = 8;

export interface GiveRaiseInput {
  companyId: string;
  employeeId: string;
  newWage: number;
  day: number;
}

export function giveRaise(state: GameState, input: GiveRaiseInput): ActionResult {
  const employee = findActiveEmployee(state, input.companyId, input.employeeId, "giveRaise");
  if (input.newWage <= employee.wage) {
    throw new Error("giveRaise: newWage must exceed the employee's current wage");
  }

  const employees = state.employees.map((e) =>
    e.id === employee.id
      ? {
          ...e,
          wage: input.newWage,
          // A raise satisfies (at least) the expectation that prompted it.
          wageExpectation: Math.max(e.wageExpectation, input.newWage),
          happiness: clamp(e.happiness + HAPPINESS_BOOST, 0, 100),
          loyalty: clamp(e.loyalty + LOYALTY_BOOST, 0, 100),
        }
      : e,
  );

  return {
    state: { ...state, employees },
    events: [
      {
        type: "employee.raiseGiven",
        day: input.day,
        companyId: input.companyId,
        employeeId: employee.id,
        newWage: input.newWage,
      },
    ],
  };
}
