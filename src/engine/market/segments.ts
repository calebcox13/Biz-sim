// Customer segments (docs/ARCHITECTURE.md §1, §11 Phase 4). Segments are
// pure data derived from industryId — not persisted GameState — so they
// stay in sync automatically and never need a migration of their own.
// Real per-industry population/segmentation is Phase 11's job; for now
// every industry gets the same three generic archetypes, scaled only by
// that industry's referencePrice.

export interface CustomerSegment {
  id: string;
  name: string;
  /** Fraction of the addressable population in this segment (sums to 1
   *  across SEGMENT_ARCHETYPES). */
  populationShare: number;
  /** 0..1 — how strongly price above/below reference hurts conversion. */
  priceSensitivity: number;
  /** 0..1 — how strongly quality above/below neutral helps conversion. */
  qualitySensitivity: number;
  /** This segment's "normal" price, as a multiple of the industry's
   *  referencePrice (budget shoppers expect less, quality seekers expect
   *  to pay more for the better experience they want). */
  priceMultiplier: number;
  /** Fraction of this segment that considers a purchase on a given day. */
  dailyShoppingRate: number;
}

export const SEGMENT_ARCHETYPES: readonly CustomerSegment[] = [
  {
    id: "budget",
    name: "Budget shoppers",
    populationShare: 0.45,
    priceSensitivity: 0.9,
    qualitySensitivity: 0.2,
    priceMultiplier: 0.8,
    dailyShoppingRate: 0.02,
  },
  {
    id: "mainstream",
    name: "Mainstream",
    populationShare: 0.4,
    priceSensitivity: 0.5,
    qualitySensitivity: 0.5,
    priceMultiplier: 1.0,
    dailyShoppingRate: 0.02,
  },
  {
    id: "qualitySeeker",
    name: "Quality seekers",
    populationShare: 0.15,
    priceSensitivity: 0.2,
    qualitySensitivity: 0.9,
    priceMultiplier: 1.3,
    dailyShoppingRate: 0.02,
  },
];

/** Universal engine-level market size — not industry-specific yet (see
 *  file header). A city/location model in a later phase is what would
 *  make this vary. */
export const BASE_ADDRESSABLE_POPULATION = 3000;

export function segmentReferencePrice(segment: CustomerSegment, industryReferencePrice: number): number {
  return segment.priceMultiplier * industryReferencePrice;
}
