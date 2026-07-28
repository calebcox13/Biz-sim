import type { Employee, GameState } from "@/engine/state/types";

/** Shared lookup+validation for the employee actions below — every one of
 *  them needs "find this company's active employee or fail clearly." */
export function findActiveEmployee(
  state: GameState,
  companyId: string,
  employeeId: string,
  actionName: string,
): Employee {
  const employee = state.employees.find((e) => e.id === employeeId && e.companyId === companyId);
  if (!employee) throw new Error(`${actionName}: unknown employee ${employeeId}`);
  if (employee.status !== "active") {
    throw new Error(`${actionName}: employee ${employeeId} is not active (${employee.status})`);
  }
  return employee;
}
