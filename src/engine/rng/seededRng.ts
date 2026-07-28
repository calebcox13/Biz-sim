// Deterministic PRNG: every stochastic draw in the engine goes through one
// of these instances so a save's (seed, day) pair reproduces byte-identical
// outcomes (docs/ARCHITECTURE.md §5 "Determinism"). Algorithm is mulberry32
// (public domain), seeded via xmur3 so arbitrary strings work as seeds.

export interface SeededRng {
  /** Uniform float in [0, 1). */
  next(): number;
  /** Uniform float in [min, max). */
  nextRange(min: number, max: number): number;
  /** Uniform integer in [min, max], inclusive. */
  nextInt(min: number, max: number): number;
  /** True with probability `p` (default 0.5). */
  chance(p?: number): boolean;
  /** Pick one element uniformly at random. Throws on an empty array. */
  pick<T>(items: readonly T[]): T;
  /** Pick one element with probability proportional to its weight. */
  weightedPick<T>(items: readonly T[], weights: readonly number[]): T;
  /** Sample a normal(mean, stdDev) value via Box-Muller. */
  nextGaussian(mean?: number, stdDev?: number): number;
  /** Serialize current internal state for persistence (see save format). */
  getState(): string;
}

function xmur3(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  };
}

/**
 * Create a SeededRng from either a fresh seed string (e.g. a new game's
 * random seed) or a previously-persisted numeric state string (from
 * `getState()`), so an in-progress save resumes exactly where it left off
 * rather than replaying from day zero.
 */
export function createRng(seedOrState: string): SeededRng {
  const asState = Number(seedOrState);
  const initialState =
    Number.isInteger(asState) && String(asState) === seedOrState.trim()
      ? asState >>> 0
      : xmur3(seedOrState)();

  let a = initialState >>> 0;

  const next = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const nextRange = (min: number, max: number): number => min + next() * (max - min);

  const nextInt = (min: number, max: number): number =>
    Math.floor(nextRange(min, max + 1));

  const chance = (p = 0.5): boolean => next() < p;

  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) throw new Error("SeededRng.pick: empty array");
    return items[nextInt(0, items.length - 1)];
  };

  const weightedPick = <T>(items: readonly T[], weights: readonly number[]): T => {
    if (items.length === 0 || items.length !== weights.length) {
      throw new Error("SeededRng.weightedPick: items/weights length mismatch or empty");
    }
    const total = weights.reduce((sum, w) => sum + w, 0);
    if (total <= 0) throw new Error("SeededRng.weightedPick: weights must sum to > 0");
    let roll = next() * total;
    for (let i = 0; i < items.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return items[i];
    }
    return items[items.length - 1];
  };

  const nextGaussian = (mean = 0, stdDev = 1): number => {
    const u1 = Math.max(next(), Number.EPSILON);
    const u2 = next();
    const z0 = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return mean + z0 * stdDev;
  };

  const getState = (): string => String(a >>> 0);

  return { next, nextRange, nextInt, chance, pick, weightedPick, nextGaussian, getState };
}
