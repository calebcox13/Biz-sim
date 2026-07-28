// EmployeeSystem: daily drift of each active employee's stress/happiness/
// burnout/loyalty/skill/wage-expectation, plus mistake and resignation
// rolls, plus payroll accrual (docs/ARCHITECTURE.md §11 Phase 3). Runs
// before FinanceSystem so payroll/mistake/training costs are already in
// `eventsSoFar` when FinanceSystem computes the day's tax.
//
// There is no task/sales system yet (Phase 4), so "workload" isn't a real
// measurable input — stress and happiness are driven by what *is* real
// right now: pay satisfaction (wage vs. wageExpectation), personality, and
// tenure. Once Phase 4 adds work volume, that becomes another stress input
// without restructuring this system.

import { clamp, driftToward } from "@/engine/lib/math";
import type { DomainEvent } from "@/engine/events/types";
import type { Employee, EmployeeStatus, PersonalityArchetype } from "@/engine/state/types";
import type { System } from "@/engine/systems/types";

interface PersonalityModifiers {
  stressBias: number;
  resignationBias: number;
  skillGrowthMultiplier: number;
  loyaltyGrowthMultiplier: number;
}

const PERSONALITY_MODIFIERS: Record<PersonalityArchetype, PersonalityModifiers> = {
  diligent: { stressBias: -8, resignationBias: -0.0005, skillGrowthMultiplier: 1.2, loyaltyGrowthMultiplier: 1.0 },
  ambitious: { stressBias: 4, resignationBias: 0.0008, skillGrowthMultiplier: 1.1, loyaltyGrowthMultiplier: 0.9 },
  sociable: { stressBias: -4, resignationBias: -0.0003, skillGrowthMultiplier: 1.0, loyaltyGrowthMultiplier: 1.3 },
  steady: { stressBias: -10, resignationBias: -0.001, skillGrowthMultiplier: 0.9, loyaltyGrowthMultiplier: 1.1 },
  restless: { stressBias: 10, resignationBias: 0.0015, skillGrowthMultiplier: 1.15, loyaltyGrowthMultiplier: 0.7 },
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export const employeeSystem: System = (state, ctx, rng) => {
  const events: DomainEvent[] = [];
  const cashDeltaByCompany = new Map<string, number>();
  const retainedEarningsDeltaByCompany = new Map<string, number>();
  const reputationDeltaByCompany = new Map<string, number>();
  const payrollByCompany = new Map<string, { total: number; count: number }>();

  const updatedEmployees: Employee[] = state.employees.map((employee) => {
    if (employee.status !== "active") return employee;

    const company = state.companies.find((c) => c.id === employee.companyId);
    if (!company) return employee;

    const payrollEntry = payrollByCompany.get(company.id) ?? { total: 0, count: 0 };
    payrollEntry.total += employee.wage;
    payrollEntry.count += 1;
    payrollByCompany.set(company.id, payrollEntry);

    const modifiers = PERSONALITY_MODIFIERS[employee.personality];
    const wageGap = (employee.wage - employee.wageExpectation) / Math.max(employee.wageExpectation, 1);

    const stressTarget = clamp(35 - wageGap * 60 + modifiers.stressBias + employee.burnout * 0.15, 0, 100);
    const stress = clamp(
      driftToward(employee.stress, stressTarget, 0.06) + rng.nextGaussian(0, 1.5),
      0,
      100,
    );

    const burnoutDelta = stress > 70 ? 0.15 : stress < 40 ? -0.1 : 0;
    const burnout = clamp(employee.burnout + burnoutDelta, 0, 100);

    const happinessTarget = clamp(
      70 - stress * 0.4 - burnout * 0.3 + wageGap * 40 + (employee.loyalty - 50) * 0.1,
      0,
      100,
    );
    const happiness = clamp(
      driftToward(employee.happiness, happinessTarget, 0.08) + rng.nextGaussian(0, 1),
      0,
      100,
    );

    const tenureFactor = clamp(employee.experienceDays / 365, 0, 1) * 40;
    const loyaltyTarget = clamp(20 + tenureFactor + (happiness - 50) * 0.3, 0, 100);
    const loyalty = clamp(
      driftToward(employee.loyalty, loyaltyTarget, 0.015 * modifiers.loyaltyGrowthMultiplier),
      0,
      100,
    );

    const skillGrowth =
      0.03 * (1 - employee.skill / 100) * modifiers.skillGrowthMultiplier * (happiness > 50 ? 1.15 : 0.85);
    const skill = clamp(employee.skill + skillGrowth, 0, 100);

    const wageExpectationGrowthRate =
      state.economy.inflationRate / 365 +
      clamp((0.05 - state.economy.unemploymentRate) * 0.02, -0.001, 0.002) +
      (skillGrowth / 100) * 0.3;
    const wageExpectation = employee.wageExpectation * (1 + wageExpectationGrowthRate);

    let status: EmployeeStatus = employee.status;

    const mistakeChance = clamp(
      ((100 - employee.reliability) / 100) * 0.04 + (stress / 100) * 0.03,
      0,
      0.15,
    );
    if (rng.chance(mistakeChance)) {
      const cost = round2(employee.wage * rng.nextRange(0.5, 2.5));
      const reputationHit = rng.nextRange(0.05, 0.3);
      cashDeltaByCompany.set(company.id, (cashDeltaByCompany.get(company.id) ?? 0) - cost);
      retainedEarningsDeltaByCompany.set(
        company.id,
        (retainedEarningsDeltaByCompany.get(company.id) ?? 0) - cost,
      );
      reputationDeltaByCompany.set(
        company.id,
        (reputationDeltaByCompany.get(company.id) ?? 0) - reputationHit,
      );
      events.push({
        type: "employee.mistakeMade",
        day: ctx.day,
        companyId: company.id,
        employeeId: employee.id,
        name: employee.name,
        cost,
      });
      events.push({
        type: "finance.transactionRecorded",
        day: ctx.day,
        companyId: company.id,
        category: "employeeMistake",
        amount: cost,
        cashImpact: -cost,
        memo: `${employee.name} made a costly mistake`,
      });
    }

    if (wageGap < -0.1) {
      const requestChance = clamp(0.01 + (employee.ambition / 100) * 0.02, 0, 0.05);
      if (rng.chance(requestChance)) {
        events.push({
          type: "employee.raiseRequested",
          day: ctx.day,
          companyId: company.id,
          employeeId: employee.id,
          name: employee.name,
        });
      }
    }

    // Reference point is 40, not "neutral" 50/60 — that's where a brand
    // new hire starts (see STARTING_HAPPINESS/STARTING_LOYALTY in
    // actions/hireEmployee.ts), so a freshly hired, fairly treated
    // employee carries ~zero baseline flight risk. Resignation pressure
    // only builds once someone is treated *worse* than a new hire's
    // starting point, not merely below some arbitrary "happy" threshold.
    const rawResignPressure = clamp((40 - happiness) * 0.0008 + (40 - loyalty) * 0.0006, 0, 0.05);
    const resignChance = clamp(rawResignPressure + modifiers.resignationBias, 0, 0.08);
    if (rng.chance(resignChance)) {
      status = "resigned";
      events.push({
        type: "employee.resigned",
        day: ctx.day,
        companyId: company.id,
        employeeId: employee.id,
        name: employee.name,
      });
    }

    return {
      ...employee,
      experienceDays: employee.experienceDays + 1,
      stress,
      burnout,
      happiness,
      loyalty,
      skill,
      wageExpectation,
      status,
    };
  });

  for (const [companyId, { total, count }] of payrollByCompany) {
    cashDeltaByCompany.set(companyId, (cashDeltaByCompany.get(companyId) ?? 0) - total);
    retainedEarningsDeltaByCompany.set(
      companyId,
      (retainedEarningsDeltaByCompany.get(companyId) ?? 0) - total,
    );
    events.push({
      type: "finance.transactionRecorded",
      day: ctx.day,
      companyId,
      category: "payroll",
      amount: total,
      cashImpact: -total,
      memo: `Payroll for ${count} employee${count === 1 ? "" : "s"}`,
    });
  }

  const companies = state.companies.map((company) => {
    const cashDelta = cashDeltaByCompany.get(company.id) ?? 0;
    const retainedDelta = retainedEarningsDeltaByCompany.get(company.id) ?? 0;
    const reputationDelta = reputationDeltaByCompany.get(company.id) ?? 0;
    if (cashDelta === 0 && retainedDelta === 0 && reputationDelta === 0) return company;
    return {
      ...company,
      cash: company.cash + cashDelta,
      retainedEarnings: company.retainedEarnings + retainedDelta,
      brandReputation: clamp(company.brandReputation + reputationDelta, 0, 100),
    };
  });

  return { state: { ...state, companies, employees: updatedEmployees }, events };
};
