import type { ActionResult } from "@/engine/actions/types";
import { findActiveEmployee } from "@/engine/actions/employeeLookup";
import { clamp } from "@/engine/lib/math";
import type { GameState } from "@/engine/state/types";

const STRESS_RELIEF = 10;
const LOYALTY_BOOST = 4;
/** $20 spent buys roughly 1 skill point, capped so a single session can't
 *  fast-track someone to expert level. */
const SKILL_GAIN_PER_DOLLAR = 1 / 20;
const MAX_SKILL_GAIN_PER_SESSION = 15;
const MIN_SKILL_GAIN_PER_SESSION = 2;

export interface TrainEmployeeInput {
  companyId: string;
  employeeId: string;
  cost: number;
  day: number;
}

export function trainEmployee(state: GameState, input: TrainEmployeeInput): ActionResult {
  if (input.cost <= 0) throw new Error("trainEmployee: cost must be positive");

  const company = state.companies.find((c) => c.id === input.companyId);
  if (!company) throw new Error(`trainEmployee: unknown company ${input.companyId}`);
  if (company.cash < input.cost) throw new Error("trainEmployee: insufficient cash");

  const employee = findActiveEmployee(state, input.companyId, input.employeeId, "trainEmployee");

  const skillGain = clamp(
    input.cost * SKILL_GAIN_PER_DOLLAR,
    MIN_SKILL_GAIN_PER_SESSION,
    MAX_SKILL_GAIN_PER_SESSION,
  );

  const employees = state.employees.map((e) =>
    e.id === employee.id
      ? {
          ...e,
          skill: clamp(e.skill + skillGain, 0, 100),
          stress: clamp(e.stress - STRESS_RELIEF, 0, 100),
          loyalty: clamp(e.loyalty + LOYALTY_BOOST, 0, 100),
        }
      : e,
  );

  const companies = state.companies.map((c) =>
    c.id === company.id ? { ...c, cash: c.cash - input.cost } : c,
  );

  return {
    state: { ...state, companies, employees },
    events: [
      {
        type: "employee.trained",
        day: input.day,
        companyId: input.companyId,
        employeeId: employee.id,
        skillGain,
      },
      {
        type: "finance.transactionRecorded",
        day: input.day,
        companyId: input.companyId,
        category: "training",
        amount: input.cost,
        cashImpact: -input.cost,
        memo: `Training for ${employee.name}`,
      },
    ],
  };
}
