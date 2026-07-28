// Player action: hire from the current labor market (docs/ARCHITECTURE.md
// §11 Phase 3). The candidate was already generated deterministically by
// generateCandidatePool; hiring itself needs no further randomness — the
// only question is whether the offered wage clears the candidate's bar.

import type { ActionResult } from "@/engine/actions/types";
import type { CandidateProfile } from "@/engine/labor/candidates";
import type { Employee, GameState } from "@/engine/state/types";

/** A lowball offer is rejected outright rather than silently accepted —
 *  candidates won't take meaningfully less than they're asking for. */
const MIN_ACCEPTABLE_OFFER_RATIO = 0.9;

const STARTING_HAPPINESS = 70;
const STARTING_STRESS = 20;
const STARTING_BURNOUT = 0;
const STARTING_LOYALTY = 40;

export interface HireEmployeeInput {
  companyId: string;
  candidate: CandidateProfile;
  offeredWage: number;
  day: number;
}

export function hireEmployee(
  state: GameState,
  input: HireEmployeeInput,
  newEmployeeId: string,
): ActionResult {
  if (input.offeredWage <= 0) throw new Error("hireEmployee: offeredWage must be positive");

  const company = state.companies.find((c) => c.id === input.companyId);
  if (!company) throw new Error(`hireEmployee: unknown company ${input.companyId}`);

  const minAcceptable = input.candidate.wageExpectation * MIN_ACCEPTABLE_OFFER_RATIO;
  if (input.offeredWage < minAcceptable) {
    throw new Error(
      `hireEmployee: offer too low — ${input.candidate.name} expects at least ${minAcceptable.toFixed(2)}/day`,
    );
  }

  const employee: Employee = {
    id: newEmployeeId,
    companyId: input.companyId,
    name: input.candidate.name,
    role: input.candidate.role,
    skill: input.candidate.skill,
    experienceDays: 0,
    personality: input.candidate.personality,
    ambition: input.candidate.ambition,
    reliability: input.candidate.reliability,
    happiness: STARTING_HAPPINESS,
    stress: STARTING_STRESS,
    burnout: STARTING_BURNOUT,
    loyalty: STARTING_LOYALTY,
    wage: input.offeredWage,
    wageExpectation: input.candidate.wageExpectation,
    hiredDay: input.day,
    status: "active",
  };

  return {
    state: { ...state, employees: [...state.employees, employee] },
    events: [
      {
        type: "employee.hired",
        day: input.day,
        companyId: input.companyId,
        employeeId: employee.id,
        name: employee.name,
        role: employee.role,
        wage: employee.wage,
      },
    ],
  };
}
