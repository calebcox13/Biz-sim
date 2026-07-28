import { describe, expect, it } from "vitest";
import { createInitialState } from "@/engine/state/createInitialState";
import { setPrice } from "@/engine/actions/setPrice";

const COMPANY_ID = "co_test";

function newState() {
  return createInitialState({
    seed: "set-price-test",
    playerCompanyId: COMPANY_ID,
    companyName: "Test Co",
    industryId: "window-cleaning",
    startingCash: 10_000,
  });
}

describe("setPrice", () => {
  it("updates the company's price and emits a priceChanged event", () => {
    const state = newState();
    const { state: after, events } = setPrice(state, {
      companyId: COMPANY_ID,
      newPrice: 150,
      day: 0,
    });

    expect(after.companies[0].price).toBe(150);
    expect(events).toEqual([
      { type: "sales.priceChanged", day: 0, companyId: COMPANY_ID, newPrice: 150 },
    ]);
  });

  it("does not mutate the input state", () => {
    const state = newState();
    const originalPrice = state.companies[0].price;
    setPrice(state, { companyId: COMPANY_ID, newPrice: 999, day: 0 });
    expect(state.companies[0].price).toBe(originalPrice);
  });

  it("rejects a non-positive price", () => {
    const state = newState();
    expect(() => setPrice(state, { companyId: COMPANY_ID, newPrice: 0, day: 0 })).toThrow();
    expect(() => setPrice(state, { companyId: COMPANY_ID, newPrice: -5, day: 0 })).toThrow();
  });

  it("rejects an unknown company", () => {
    const state = newState();
    expect(() => setPrice(state, { companyId: "nope", newPrice: 100, day: 0 })).toThrow();
  });
});
