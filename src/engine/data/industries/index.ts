// STUB: id/name/baseDailyOverhead/referencePrice/baseCogsRatio only,
// enough to populate a picker and give FinanceSystem/SalesSystem
// something industry-flavored to work with. The full IndustryDefinition
// (offerings, skills, seasonality, etc. — see docs/ARCHITECTURE.md §8)
// lands in Phase 11 as the extensibility proof; generic engine systems
// must never special-case an industry by name.
//
// referencePrice is deliberately kept in a $5-$450 band for every
// industry, even ones (real estate, construction) whose real-world unit
// economics are much lumpier (a single house sale, a full roof
// replacement). Phase 4's SalesSystem models one generic "job/order/visit"
// per day of capacity — a real per-industry transaction-frequency model
// is Phase 11's job, not this stub's.

export interface IndustryOption {
  id: string;
  name: string;
  /** Daily overhead (rent/utilities/insurance placeholder) FinanceSystem
   *  accrues for a company in this industry. Replaced by a real cost
   *  model once IndustryDefinition lands. */
  baseDailyOverhead: number;
  /** Default price for the company's one generic offering, and the
   *  price customer segments compare against (see engine/market). */
  referencePrice: number;
  /** Fraction of price that's cost-of-goods-sold per unit sold. */
  baseCogsRatio: number;
}

export const INDUSTRY_OPTIONS: readonly IndustryOption[] = [
  { id: "window-cleaning", name: "Window Cleaning", baseDailyOverhead: 35, referencePrice: 90, baseCogsRatio: 0.15 },
  { id: "roofing", name: "Roofing", baseDailyOverhead: 90, referencePrice: 450, baseCogsRatio: 0.45 },
  { id: "coffee-shop", name: "Coffee Shop", baseDailyOverhead: 220, referencePrice: 6, baseCogsRatio: 0.35 },
  { id: "hvac", name: "HVAC", baseDailyOverhead: 110, referencePrice: 180, baseCogsRatio: 0.4 },
  { id: "landscaping", name: "Landscaping", baseDailyOverhead: 60, referencePrice: 95, baseCogsRatio: 0.25 },
  { id: "restaurant", name: "Restaurant", baseDailyOverhead: 380, referencePrice: 32, baseCogsRatio: 0.32 },
  { id: "saas", name: "SaaS", baseDailyOverhead: 150, referencePrice: 45, baseCogsRatio: 0.08 },
  { id: "ai-company", name: "AI Company", baseDailyOverhead: 400, referencePrice: 180, baseCogsRatio: 0.15 },
  { id: "consulting", name: "Consulting", baseDailyOverhead: 45, referencePrice: 250, baseCogsRatio: 0.05 },
  { id: "construction", name: "Construction", baseDailyOverhead: 200, referencePrice: 380, baseCogsRatio: 0.55 },
  { id: "manufacturing", name: "Manufacturing", baseDailyOverhead: 500, referencePrice: 220, baseCogsRatio: 0.6 },
  { id: "retail", name: "Retail", baseDailyOverhead: 260, referencePrice: 40, baseCogsRatio: 0.55 },
  { id: "ecommerce", name: "Ecommerce", baseDailyOverhead: 140, referencePrice: 48, baseCogsRatio: 0.5 },
  { id: "logistics", name: "Logistics", baseDailyOverhead: 320, referencePrice: 140, baseCogsRatio: 0.4 },
  { id: "real-estate", name: "Real Estate", baseDailyOverhead: 130, referencePrice: 350, baseCogsRatio: 0.02 },
  { id: "medical-practice", name: "Medical Practice", baseDailyOverhead: 340, referencePrice: 130, baseCogsRatio: 0.2 },
];

const BY_ID = new Map(INDUSTRY_OPTIONS.map((option) => [option.id, option]));

export function getBaseDailyOverhead(industryId: string): number {
  return BY_ID.get(industryId)?.baseDailyOverhead ?? 50;
}

export function getReferencePrice(industryId: string): number {
  return BY_ID.get(industryId)?.referencePrice ?? 50;
}

export function getBaseCogsRatio(industryId: string): number {
  return BY_ID.get(industryId)?.baseCogsRatio ?? 0.3;
}
