import type { FixedAsset } from "@/engine/state/types";

/**
 * Straight-line depreciation for one day: (cost - salvageValue) /
 * usefulLifeDays, capped so accumulatedDepreciation never exceeds the
 * depreciable base.
 */
export function dailyStraightLineDepreciation(asset: FixedAsset): number {
  const depreciableBase = asset.cost - asset.salvageValue;
  const remaining = depreciableBase - asset.accumulatedDepreciation;
  if (remaining <= 0) return 0;

  const scheduled = depreciableBase / asset.usefulLifeDays;
  return Math.min(scheduled, remaining);
}
