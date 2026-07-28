import { describe, expect, it } from "vitest";
import { createRng } from "@/engine/rng/seededRng";

describe("createRng", () => {
  it("is deterministic: same seed produces the same stream", () => {
    const a = createRng("seed-1");
    const b = createRng("seed-1");
    const drawsA = Array.from({ length: 20 }, () => a.next());
    const drawsB = Array.from({ length: 20 }, () => b.next());
    expect(drawsA).toEqual(drawsB);
  });

  it("different seeds produce different streams", () => {
    const a = createRng("seed-1");
    const b = createRng("seed-2");
    const drawsA = Array.from({ length: 10 }, () => a.next());
    const drawsB = Array.from({ length: 10 }, () => b.next());
    expect(drawsA).not.toEqual(drawsB);
  });

  it("next() stays within [0, 1)", () => {
    const rng = createRng("bounds-check");
    for (let i = 0; i < 500; i++) {
      const v = rng.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("getState() lets a stream resume exactly where it left off", () => {
    const original = createRng("resume-check");
    original.next();
    original.next();
    const mid = original.getState();
    const expectedNext = original.next();

    const resumed = createRng(mid);
    expect(resumed.next()).toBe(expectedNext);
  });

  it("nextInt is inclusive of both bounds and never exceeds them", () => {
    const rng = createRng("int-check");
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) {
      const v = rng.nextInt(1, 5);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(5);
      seen.add(v);
    }
    expect(seen).toEqual(new Set([1, 2, 3, 4, 5]));
  });

  it("weightedPick respects zero-weight exclusion over many draws", () => {
    const rng = createRng("weighted-check");
    const items = ["never", "always"];
    const weights = [0, 1];
    for (let i = 0; i < 200; i++) {
      expect(rng.weightedPick(items, weights)).toBe("always");
    }
  });

  it("weightedPick throws on non-positive total weight", () => {
    const rng = createRng("weighted-zero");
    expect(() => rng.weightedPick(["a", "b"], [0, 0])).toThrow();
  });

  it("pick throws on an empty array", () => {
    const rng = createRng("pick-empty");
    expect(() => rng.pick([])).toThrow();
  });
});
