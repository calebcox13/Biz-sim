// STUB: id/name only, enough to populate a picker. The full
// IndustryDefinition (offerings, skills, seasonality, etc. — see
// docs/ARCHITECTURE.md §8) lands in Phase 11 as the extensibility proof;
// generic engine systems must never special-case an industry by name.

export interface IndustryOption {
  id: string;
  name: string;
}

export const INDUSTRY_OPTIONS: readonly IndustryOption[] = [
  { id: "window-cleaning", name: "Window Cleaning" },
  { id: "roofing", name: "Roofing" },
  { id: "coffee-shop", name: "Coffee Shop" },
  { id: "hvac", name: "HVAC" },
  { id: "landscaping", name: "Landscaping" },
  { id: "restaurant", name: "Restaurant" },
  { id: "saas", name: "SaaS" },
  { id: "ai-company", name: "AI Company" },
  { id: "consulting", name: "Consulting" },
  { id: "construction", name: "Construction" },
  { id: "manufacturing", name: "Manufacturing" },
  { id: "retail", name: "Retail" },
  { id: "ecommerce", name: "Ecommerce" },
  { id: "logistics", name: "Logistics" },
  { id: "real-estate", name: "Real Estate" },
  { id: "medical-practice", name: "Medical Practice" },
];
