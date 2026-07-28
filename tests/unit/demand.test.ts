import { describe, expect, it } from "vitest";
import {
  computeCapacity,
  computeCompanyQuality,
  computeConversionProbability,
  computeSatisfaction,
  estimateSegmentDemand,
} from "@/engine/market/demand";
import { SEGMENT_ARCHETYPES } from "@/engine/market/segments";
import { createRng } from "@/engine/rng/seededRng";
import type { Employee } from "@/engine/state/types";

const MAINSTREAM = SEGMENT_ARCHETYPES.find((s) => s.id === "mainstream")!;

function employee(overrides: Partial<Employee> = {}): Employee {
  return {
    id: "e1",
    companyId: "co-1",
    name: "Test",
    role: "Staff",
    skill: 50,
    experienceDays: 0,
    personality: "steady",
    ambition: 50,
    reliability: 50,
    happiness: 70,
    stress: 20,
    burnout: 0,
    loyalty: 40,
    wage: 100,
    wageExpectation: 100,
    hiredDay: 0,
    status: "active",
    ...overrides,
  };
}

describe("computeCompanyQuality", () => {
  it("returns the solo-founder baseline with no employees", () => {
    expect(computeCompanyQuality([])).toBe(40);
  });

  it("ignores inactive employees", () => {
    const resigned = employee({ status: "resigned", skill: 99, reliability: 99 });
    expect(computeCompanyQuality([resigned])).toBe(40);
  });

  it("increases with average skill and reliability", () => {
    const low = computeCompanyQuality([employee({ skill: 20, reliability: 20 })]);
    const high = computeCompanyQuality([employee({ skill: 90, reliability: 90 })]);
    expect(high).toBeGreaterThan(low);
  });

  it("stays within [0, 100]", () => {
    expect(computeCompanyQuality([employee({ skill: 100, reliability: 100 })])).toBeLessThanOrEqual(100);
    expect(computeCompanyQuality([employee({ skill: 0, reliability: 0 })])).toBeGreaterThanOrEqual(0);
  });
});

describe("computeCapacity", () => {
  it("solo founder has a nonzero baseline capacity", () => {
    expect(computeCapacity([])).toBeGreaterThan(0);
  });

  it("increases with each active employee", () => {
    const solo = computeCapacity([]);
    const withTwo = computeCapacity([employee({ id: "e1" }), employee({ id: "e2" })]);
    expect(withTwo).toBeGreaterThan(solo);
  });

  it("does not count fired/resigned employees", () => {
    const active = computeCapacity([employee({ id: "e1" })]);
    const withFired = computeCapacity([employee({ id: "e1" }), employee({ id: "e2", status: "fired" })]);
    expect(withFired).toBe(active);
  });
});

describe("computeConversionProbability", () => {
  it("decreases as price rises above the segment's reference price", () => {
    const cheap = computeConversionProbability(80, 50, 50, MAINSTREAM, 100);
    const expensive = computeConversionProbability(150, 50, 50, MAINSTREAM, 100);
    expect(cheap).toBeGreaterThan(expensive);
  });

  it("increases with quality", () => {
    const low = computeConversionProbability(100, 20, 50, MAINSTREAM, 100);
    const high = computeConversionProbability(100, 90, 50, MAINSTREAM, 100);
    expect(high).toBeGreaterThan(low);
  });

  it("increases with brand reputation", () => {
    const low = computeConversionProbability(100, 50, 10, MAINSTREAM, 100);
    const high = computeConversionProbability(100, 50, 90, MAINSTREAM, 100);
    expect(high).toBeGreaterThan(low);
  });

  it("stays within [0, 1]", () => {
    const extreme = computeConversionProbability(100000, 0, 0, MAINSTREAM, 1);
    expect(extreme).toBeGreaterThanOrEqual(0);
    expect(extreme).toBeLessThanOrEqual(1);
  });
});

describe("computeSatisfaction", () => {
  it("is higher for better quality at the same price", () => {
    const low = computeSatisfaction(100, 20, MAINSTREAM, 100);
    const high = computeSatisfaction(100, 90, MAINSTREAM, 100);
    expect(high).toBeGreaterThan(low);
  });

  it("is higher for a lower price at the same quality", () => {
    const cheap = computeSatisfaction(70, 50, MAINSTREAM, 100);
    const expensive = computeSatisfaction(130, 50, MAINSTREAM, 100);
    expect(cheap).toBeGreaterThan(expensive);
  });

  it("stays within [0, 100]", () => {
    expect(computeSatisfaction(100000, 0, MAINSTREAM, 1)).toBeGreaterThanOrEqual(0);
    expect(computeSatisfaction(0.01, 100, MAINSTREAM, 100)).toBeLessThanOrEqual(100);
  });
});

describe("estimateSegmentDemand", () => {
  it("produces non-negative expected customers", () => {
    const rng = createRng("demand-test");
    for (const segment of SEGMENT_ARCHETYPES) {
      const estimate = estimateSegmentDemand(segment, 90, 90, 50, 50, rng);
      expect(estimate.expectedCustomers).toBeGreaterThanOrEqual(0);
      expect(estimate.potentialShoppers).toBeGreaterThan(0);
    }
  });

  it("a much higher price meaningfully reduces expected demand on average", () => {
    const cheapRng = createRng("demand-price-test");
    const expensiveRng = createRng("demand-price-test");

    let cheapTotal = 0;
    let expensiveTotal = 0;
    for (let i = 0; i < 200; i++) {
      cheapTotal += estimateSegmentDemand(MAINSTREAM, 100, 90, 50, 50, cheapRng).expectedCustomers;
      expensiveTotal += estimateSegmentDemand(MAINSTREAM, 100, 400, 50, 50, expensiveRng).expectedCustomers;
    }
    expect(cheapTotal).toBeGreaterThan(expensiveTotal);
  });
});
