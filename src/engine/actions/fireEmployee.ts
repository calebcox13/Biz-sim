import type { ActionResult } from "@/engine/actions/types";
import { findActiveEmployee } from "@/engine/actions/employeeLookup";
import type { GameState } from "@/engine/state/types";

export interface FireEmployeeInput {
  companyId: string;
  employeeId: string;
  day: number;
}

export function fireEmployee(state: GameState, input: FireEmployeeInput): ActionResult {
  const employee = findActiveEmployee(state, input.companyId, input.employeeId, "fireEmployee");

  const employees = state.employees.map((e) =>
    e.id === employee.id ? { ...e, status: "fired" as const } : e,
  );

  return {
    state: { ...state, employees },
    events: [
      {
        type: "employee.fired",
        day: input.day,
        companyId: input.companyId,
        employeeId: employee.id,
        name: employee.name,
      },
    ],
  };
}
