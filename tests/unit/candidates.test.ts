import { describe, expect, it } from "vitest";
import { createInitialState } from "@/engine/state/createInitialState";
import { generateCandidatePool } from "@/engine/labor/candidates";
import type { GameState } from "@/engine/state/types";

function newState(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createInitialState({
      seed: "candidates-test",
      playerCompanyId: "co_test",
      companyName: "Test Co",
      industryId: "window-cleaning",
      startingCash: 10_000,
    }),
    ...overrides,
  };
}

describe("generateCandidatePool", () => {
  it("is deterministic: same state produces the same pool every time (browsing doesn't mutate)", () => {
    const state = newState();
    const poolA = generateCandidatePool(state, "Technician", 5);
    const poolB = generateCandidatePool(state, "Technician", 5);
    expect(poolA).toEqual(poolB);
  });

  it("does not mutate rngState — the same day's pool is stable no matter how many times it's viewed", () => {
    const state = newState();
    const before = state.rngState;
    generateCandidatePool(state, "Technician", 5);
    expect(state.rngState).toBe(before);
  });

  it("changes once the underlying rngState changes (a new day = a new pool)", () => {
    const stateA = newState({ rngState: "seed-a" });
    const stateB = newState({ rngState: "seed-b" });
    const poolA = generateCandidatePool(stateA, "Technician", 5);
    const poolB = generateCandidatePool(stateB, "Technician", 5);
    expect(poolA).not.toEqual(poolB);
  });

  it("stamps every candidate with the requested role", () => {
    const pool = generateCandidatePool(newState(), "Sales Lead", 5);
    for (const candidate of pool) {
      expect(candidate.role).toBe("Sales Lead");
    }
  });

  it("returns candidates within plausible stat bounds", () => {
    const pool = generateCandidatePool(newState(), "Technician", 30);
    for (const c of pool) {
      expect(c.skill).toBeGreaterThanOrEqual(0);
      expect(c.skill).toBeLessThanOrEqual(100);
      expect(c.ambition).toBeGreaterThanOrEqual(0);
      expect(c.ambition).toBeLessThanOrEqual(100);
      expect(c.reliability).toBeGreaterThanOrEqual(0);
      expect(c.reliability).toBeLessThanOrEqual(100);
      expect(c.wageExpectation).toBeGreaterThan(0);
      expect(c.name.trim().length).toBeGreaterThan(0);
    }
  });

  it("higher unemployment produces lower average wage expectations for the same skill mix", () => {
    const tightMarket = newState();
    tightMarket.economy.unemploymentRate = 0.02;
    const looseMarket = newState();
    looseMarket.economy.unemploymentRate = 0.15;

    // Same rngState so the underlying skill draws are the same sequence;
    // only the market-tightness multiplier on wage expectation differs.
    const tightPool = generateCandidatePool(tightMarket, "Technician", 50);
    const loosePool = generateCandidatePool(looseMarket, "Technician", 50);

    const avg = (pool: typeof tightPool) =>
      pool.reduce((sum, c) => sum + c.wageExpectation / c.skill, 0) / pool.length;

    expect(avg(loosePool)).toBeLessThan(avg(tightPool));
  });

  it("rejects a non-positive count", () => {
    expect(() => generateCandidatePool(newState(), "Technician", 0)).toThrow();
  });
});
