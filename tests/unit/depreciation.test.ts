import { describe, expect, it } from "vitest";
import { dailyStraightLineDepreciation } from "@/engine/finance/depreciation";
import type { FixedAsset } from "@/engine/state/types";

function asset(overrides: Partial<FixedAsset> = {}): FixedAsset {
  return {
    id: "asset-1",
    companyId: "co-1",
    name: "Van",
    cost: 3650,
    salvageValue: 0,
    purchaseDay: 0,
    usefulLifeDays: 365,
    accumulatedDepreciation: 0,
    ...overrides,
  };
}

describe("dailyStraightLineDepreciation", () => {
  it("depreciates (cost - salvage) / usefulLifeDays per day", () => {
    expect(dailyStraightLineDepreciation(asset())).toBeCloseTo(10, 6);
  });

  it("accounts for salvage value in the depreciable base", () => {
    const dep = dailyStraightLineDepreciation(asset({ cost: 3650, salvageValue: 650, usefulLifeDays: 300 }));
    expect(dep).toBeCloseTo(10, 6);
  });

  it("caps the final day's depreciation so accumulated never exceeds the depreciable base", () => {
    const almostFullyDepreciated = asset({ accumulatedDepreciation: 3645 });
    expect(dailyStraightLineDepreciation(almostFullyDepreciated)).toBeCloseTo(5, 6);
  });

  it("returns 0 once fully depreciated", () => {
    const fullyDepreciated = asset({ accumulatedDepreciation: 3650 });
    expect(dailyStraightLineDepreciation(fullyDepreciated)).toBe(0);
  });

  it("running it usefulLifeDays times fully depreciates the asset", () => {
    let a = asset();
    for (let day = 0; day < a.usefulLifeDays; day++) {
      const dep = dailyStraightLineDepreciation(a);
      a = { ...a, accumulatedDepreciation: a.accumulatedDepreciation + dep };
    }
    expect(a.accumulatedDepreciation).toBeCloseTo(a.cost - a.salvageValue, 6);
    expect(dailyStraightLineDepreciation(a)).toBe(0);
  });
});
