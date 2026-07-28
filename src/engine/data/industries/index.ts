// STUB: id/name/baseDailyOverhead only, enough to populate a picker and
// give FinanceSystem something industry-flavored to accrue. The full
// IndustryDefinition (offerings, skills, seasonality, etc. — see
// docs/ARCHITECTURE.md §8) lands in Phase 11 as the extensibility proof;
// generic engine systems must never special-case an industry by name.

export interface IndustryOption {
  id: string;
  name: string;
  /** Daily overhead (rent/utilities/insurance placeholder) FinanceSystem
   *  accrues for a company in this industry. Replaced by a real cost
   *  model once IndustryDefinition lands. */
  baseDailyOverhead: number;
}

export const INDUSTRY_OPTIONS: readonly IndustryOption[] = [
  { id: "window-cleaning", name: "Window Cleaning", baseDailyOverhead: 35 },
  { id: "roofing", name: "Roofing", baseDailyOverhead: 90 },
  { id: "coffee-shop", name: "Coffee Shop", baseDailyOverhead: 220 },
  { id: "hvac", name: "HVAC", baseDailyOverhead: 110 },
  { id: "landscaping", name: "Landscaping", baseDailyOverhead: 60 },
  { id: "restaurant", name: "Restaurant", baseDailyOverhead: 380 },
  { id: "saas", name: "SaaS", baseDailyOverhead: 150 },
  { id: "ai-company", name: "AI Company", baseDailyOverhead: 400 },
  { id: "consulting", name: "Consulting", baseDailyOverhead: 45 },
  { id: "construction", name: "Construction", baseDailyOverhead: 200 },
  { id: "manufacturing", name: "Manufacturing", baseDailyOverhead: 500 },
  { id: "retail", name: "Retail", baseDailyOverhead: 260 },
  { id: "ecommerce", name: "Ecommerce", baseDailyOverhead: 140 },
  { id: "logistics", name: "Logistics", baseDailyOverhead: 320 },
  { id: "real-estate", name: "Real Estate", baseDailyOverhead: 130 },
  { id: "medical-practice", name: "Medical Practice", baseDailyOverhead: 340 },
];

const BY_ID = new Map(INDUSTRY_OPTIONS.map((option) => [option.id, option]));

export function getBaseDailyOverhead(industryId: string): number {
  return BY_ID.get(industryId)?.baseDailyOverhead ?? 50;
}
