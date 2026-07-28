import { describe, expect, it } from "vitest";
import { createInitialState } from "@/engine/state/createInitialState";
import { takeLoan } from "@/engine/actions/takeLoan";
import { purchaseEquipment } from "@/engine/actions/purchaseEquipment";

function newState() {
  return createInitialState({
    seed: "actions-test",
    playerCompanyId: "co_test",
    companyName: "Test Co",
    industryId: "window-cleaning",
    startingCash: 10_000,
  });
}

describe("takeLoan", () => {
  it("adds a loan and credits cash by the principal", () => {
    const state = newState();
    const { state: after, events } = takeLoan(
      state,
      { companyId: "co_test", amount: 5000, annualRate: 0.08, termDays: 365, day: 0 },
      "loan_1",
    );

    expect(after.companies[0].cash).toBe(15_000);
    expect(after.loans).toHaveLength(1);
    expect(after.loans[0]).toMatchObject({
      id: "loan_1",
      principal: 5000,
      remainingPrincipal: 5000,
      status: "active",
    });
    expect(events.map((e) => e.type)).toEqual([
      "finance.loanTaken",
      "finance.transactionRecorded",
    ]);
  });

  it("does not mutate the input state", () => {
    const state = newState();
    takeLoan(state, { companyId: "co_test", amount: 1000, annualRate: 0.05, termDays: 30, day: 0 }, "loan_1");
    expect(state.loans).toHaveLength(0);
    expect(state.companies[0].cash).toBe(10_000);
  });

  it("rejects a non-positive amount, non-positive term, or unknown company", () => {
    const state = newState();
    expect(() =>
      takeLoan(state, { companyId: "co_test", amount: 0, annualRate: 0.05, termDays: 30, day: 0 }, "x"),
    ).toThrow();
    expect(() =>
      takeLoan(state, { companyId: "co_test", amount: 1000, annualRate: 0.05, termDays: 0, day: 0 }, "x"),
    ).toThrow();
    expect(() =>
      takeLoan(state, { companyId: "nope", amount: 1000, annualRate: 0.05, termDays: 30, day: 0 }, "x"),
    ).toThrow();
  });
});

describe("purchaseEquipment", () => {
  it("creates a fixed asset and debits cash by the cost", () => {
    const state = newState();
    const { state: after, events } = purchaseEquipment(
      state,
      { companyId: "co_test", name: "Van", cost: 4000, usefulLifeDays: 400, day: 0 },
      "asset_1",
    );

    expect(after.companies[0].cash).toBe(6000);
    expect(after.fixedAssets).toHaveLength(1);
    expect(after.fixedAssets[0]).toMatchObject({
      id: "asset_1",
      name: "Van",
      cost: 4000,
      accumulatedDepreciation: 0,
    });
    expect(events.map((e) => e.type)).toEqual([
      "finance.equipmentPurchased",
      "finance.transactionRecorded",
    ]);
  });

  it("rejects a purchase the company can't afford", () => {
    const state = newState();
    expect(() =>
      purchaseEquipment(
        state,
        { companyId: "co_test", name: "Too expensive", cost: 999_999, usefulLifeDays: 100, day: 0 },
        "asset_1",
      ),
    ).toThrow(/insufficient cash/);
  });

  it("rejects salvage value >= cost", () => {
    const state = newState();
    expect(() =>
      purchaseEquipment(
        state,
        { companyId: "co_test", name: "Bad salvage", cost: 1000, usefulLifeDays: 100, salvageValue: 1000, day: 0 },
        "asset_1",
      ),
    ).toThrow();
  });
});
