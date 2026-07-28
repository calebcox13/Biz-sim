/** Shared numeric helpers used across systems (kept dependency-free like
 *  the rest of the engine). */

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Exponential drift toward a target, e.g. `driftToward(stress, target, 0.1)`
 *  moves 10% of the remaining gap per call — used for slow-moving employee
 *  state (stress/happiness/loyalty) instead of snapping straight to target. */
export function driftToward(current: number, target: number, rate: number): number {
  return current + (target - current) * rate;
}
