import { describe, expect, it } from "vitest";
import { createInitialState } from "@/engine/state/createInitialState";
import { advanceDays, tick } from "@/engine/pipeline";

function newState(seed: string) {
  return createInitialState({
    seed,
    playerCompanyId: "co_test",
    companyName: "Test Co",
    industryId: "window-cleaning",
    startingCash: 10_000,
  });
}

describe("pipeline.tick + economySystem", () => {
  it("is deterministic: same seed + same number of ticks yields identical state", () => {
    const resultA = advanceDays(newState("determinism-seed"), 50);
    const resultB = advanceDays(newState("determinism-seed"), 50);
    expect(resultA.state).toEqual(resultB.state);
    expect(resultA.events).toEqual(resultB.events);
  });

  it("increments day by exactly one per tick", () => {
    const state = newState("day-check");
    const result = tick(state);
    expect(result.state.day).toBe(state.day + 1);
  });

  it("advanceDays(n) matches n sequential tick() calls", () => {
    let sequential = newState("sequential-check");
    for (let i = 0; i < 30; i++) {
      sequential = tick(sequential).state;
    }
    const batched = advanceDays(newState("sequential-check"), 30);
    expect(batched.state).toEqual(sequential);
  });

  it("keeps macro rates within their configured plausible bounds over a long run", () => {
    const result = advanceDays(newState("bounds-check"), 3000);
    expect(result.state.economy.inflationRate).toBeGreaterThanOrEqual(-0.02);
    expect(result.state.economy.inflationRate).toBeLessThanOrEqual(0.15);
    expect(result.state.economy.interestRate).toBeGreaterThanOrEqual(0);
    expect(result.state.economy.interestRate).toBeLessThanOrEqual(0.2);
    expect(result.state.economy.unemploymentRate).toBeGreaterThanOrEqual(0.02);
    expect(result.state.economy.unemploymentRate).toBeLessThanOrEqual(0.25);
  });

  it("emits an economy.rateUpdated event every tick", () => {
    const result = advanceDays(newState("rate-events"), 10);
    const rateEvents = result.events.filter((e) => e.type === "economy.rateUpdated");
    expect(rateEvents).toHaveLength(10);
  });

  it("cycles through phases over a long run and emits cyclePhaseChanged on transition", () => {
    const result = advanceDays(newState("cycle-check"), 3000);
    const phaseEvents = result.events.filter((e) => e.type === "economy.cyclePhaseChanged");
    // Expansion alone has a 180-day minimum, so a 3000-day run should see
    // at least a couple of regime transitions without being flaky about
    // the exact count (transitions are probabilistic after the minimum).
    expect(phaseEvents.length).toBeGreaterThan(0);
  });

  it("never transitions phase before that phase's minimum duration has elapsed", () => {
    const result = advanceDays(newState("min-duration-check"), 200);
    const firstTransition = result.events.find((e) => e.type === "economy.cyclePhaseChanged");
    if (firstTransition) {
      // expansion's minDays is 180
      expect(firstTransition.day).toBeGreaterThanOrEqual(180);
    }
  });

  it("does not mutate the input state object (systems are pure)", () => {
    const state = newState("purity-check");
    const snapshotDay = state.day;
    const snapshotRng = state.rngState;
    tick(state);
    expect(state.day).toBe(snapshotDay);
    expect(state.rngState).toBe(snapshotRng);
  });
});
