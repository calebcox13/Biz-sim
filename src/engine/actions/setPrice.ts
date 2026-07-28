import type { ActionResult } from "@/engine/actions/types";
import type { GameState } from "@/engine/state/types";

export interface SetPriceInput {
  companyId: string;
  newPrice: number;
  day: number;
}

/** Player action: reprice the company's one offering (docs/ARCHITECTURE.md
 *  §11 Phase 4 "pricing"). Takes effect for SalesSystem's very next tick —
 *  no cooldown or negotiation, unlike wage changes which affect a specific
 *  employee's relationship with the company. */
export function setPrice(state: GameState, input: SetPriceInput): ActionResult {
  if (input.newPrice <= 0) throw new Error("setPrice: newPrice must be positive");

  const company = state.companies.find((c) => c.id === input.companyId);
  if (!company) throw new Error(`setPrice: unknown company ${input.companyId}`);

  const companies = state.companies.map((c) =>
    c.id === company.id ? { ...c, price: input.newPrice } : c,
  );

  return {
    state: { ...state, companies },
    events: [{ type: "sales.priceChanged", day: input.day, companyId: input.companyId, newPrice: input.newPrice }],
  };
}
