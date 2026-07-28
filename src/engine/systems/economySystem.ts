// EconomySystem: macro variables (inflation, interest, unemployment) as a
// mean-reverting stochastic process, modulated by a regime-switching
// business cycle (expansion -> peak -> recession -> trough -> ...). Phase
// has a minimum duration and then an escalating chance to transition,
// which is what gives booms/recessions realistic irregular-but-not-random
// timing instead of either fixed periods or memoryless coin flips.

import type { CyclePhase, EconomyState, GameState } from "@/engine/state/types";
import type { System } from "@/engine/systems/types";

interface PhaseParams {
  inflationTarget: number;
  interestTarget: number;
  unemploymentTarget: number;
  /** Days that must elapse in this phase before a transition can roll. */
  minDays: number;
  /** Daily probability of transitioning once minDays has elapsed. */
  transitionChance: number;
  next: CyclePhase;
}

const PHASE_PARAMS: Record<CyclePhase, PhaseParams> = {
  expansion: {
    inflationTarget: 0.025,
    interestTarget: 0.035,
    unemploymentTarget: 0.045,
    minDays: 180,
    transitionChance: 0.004,
    next: "peak",
  },
  peak: {
    inflationTarget: 0.045,
    interestTarget: 0.055,
    unemploymentTarget: 0.035,
    minDays: 30,
    transitionChance: 0.02,
    next: "recession",
  },
  recession: {
    inflationTarget: 0.01,
    interestTarget: 0.015,
    unemploymentTarget: 0.08,
    minDays: 90,
    transitionChance: 0.006,
    next: "trough",
  },
  trough: {
    inflationTarget: 0.015,
    interestTarget: 0.02,
    unemploymentTarget: 0.07,
    minDays: 60,
    transitionChance: 0.01,
    next: "expansion",
  },
};

const REVERSION_SPEED = 0.02;
const NOISE_STD_DEV = 0.0015;

const BOUNDS = {
  inflationRate: [-0.02, 0.15] as const,
  interestRate: [0, 0.2] as const,
  unemploymentRate: [0.02, 0.25] as const,
};

function clamp(value: number, [min, max]: readonly [number, number]): number {
  return Math.min(max, Math.max(min, value));
}

function reviseRate(current: number, target: number, rng: { nextGaussian: (m?: number, s?: number) => number }): number {
  const drift = REVERSION_SPEED * (target - current);
  const noise = rng.nextGaussian(0, NOISE_STD_DEV);
  return current + drift + noise;
}

export const economySystem: System = (state, ctx, rng) => {
  const prev = state.economy;
  const params = PHASE_PARAMS[prev.cyclePhase];

  let phase = prev.cyclePhase;
  let cycleDayInPhase = prev.cycleDayInPhase + 1;
  const phaseChanged = cycleDayInPhase >= params.minDays && rng.chance(params.transitionChance);

  if (phaseChanged) {
    phase = params.next;
    cycleDayInPhase = 0;
  }

  const activeParams = PHASE_PARAMS[phase];

  const nextEconomy: EconomyState = {
    inflationRate: clamp(
      reviseRate(prev.inflationRate, activeParams.inflationTarget, rng),
      BOUNDS.inflationRate,
    ),
    interestRate: clamp(
      reviseRate(prev.interestRate, activeParams.interestTarget, rng),
      BOUNDS.interestRate,
    ),
    unemploymentRate: clamp(
      reviseRate(prev.unemploymentRate, activeParams.unemploymentTarget, rng),
      BOUNDS.unemploymentRate,
    ),
    cyclePhase: phase,
    cycleDayInPhase,
  };

  const nextState: GameState = { ...state, economy: nextEconomy };

  const events = phaseChanged
    ? [
        {
          type: "economy.cyclePhaseChanged" as const,
          day: ctx.day,
          from: prev.cyclePhase,
          to: phase,
        },
        {
          type: "economy.rateUpdated" as const,
          day: ctx.day,
          inflationRate: nextEconomy.inflationRate,
          interestRate: nextEconomy.interestRate,
          unemploymentRate: nextEconomy.unemploymentRate,
        },
      ]
    : [
        {
          type: "economy.rateUpdated" as const,
          day: ctx.day,
          inflationRate: nextEconomy.inflationRate,
          interestRate: nextEconomy.interestRate,
          unemploymentRate: nextEconomy.unemploymentRate,
        },
      ];

  return { state: nextState, events };
};
