import type { ActionResult } from "@/engine/actions/types";
import { findActiveEmployee } from "@/engine/actions/employeeLookup";
import { clamp } from "@/engine/lib/math";
import type { GameState } from "@/engine/state/types";

// A promotion is a bigger morale event than a plain raise — it satisfies
// ambition/growth, not just pay — plus a small skill bump from the step up
// in responsibility.
const HAPPINESS_BOOST = 18;
const LOYALTY_BOOST = 15;
const SKILL_BOOST = 3;

export interface PromoteEmployeeInput {
  companyId: string;
  employeeId: string;
  newRole: string;
  newWage: number;
  day: number;
}

export function promoteEmployee(state: GameState, input: PromoteEmployeeInput): ActionResult {
  const employee = findActiveEmployee(state, input.companyId, input.employeeId, "promoteEmployee");
  if (!input.newRole.trim()) throw new Error("promoteEmployee: newRole is required");
  if (input.newWage <= employee.wage) {
    throw new Error("promoteEmployee: newWage must exceed the employee's current wage");
  }

  const employees = state.employees.map((e) =>
    e.id === employee.id
      ? {
          ...e,
          role: input.newRole,
          wage: input.newWage,
          wageExpectation: Math.max(e.wageExpectation, input.newWage),
          skill: clamp(e.skill + SKILL_BOOST, 0, 100),
          happiness: clamp(e.happiness + HAPPINESS_BOOST, 0, 100),
          loyalty: clamp(e.loyalty + LOYALTY_BOOST, 0, 100),
        }
      : e,
  );

  return {
    state: { ...state, employees },
    events: [
      {
        type: "employee.promoted",
        day: input.day,
        companyId: input.companyId,
        employeeId: employee.id,
        newRole: input.newRole,
        newWage: input.newWage,
      },
    ],
  };
}
