import { describe, expect, it } from "vitest";
import { createInitialState } from "@/engine/state/createInitialState";
import { advanceDays, tick } from "@/engine/pipeline";
import { hireEmployee } from "@/engine/actions/hireEmployee";
import { setPrice } from "@/engine/actions/setPrice";
import { buildBalanceSheet } from "@/engine/finance/statements";
import { getReferencePrice } from "@/engine/data/industries";
import type { CandidateProfile } from "@/engine/labor/candidates";
import type { GameState } from "@/engine/state/types";

const COMPANY_ID = "co_test";
const INDUSTRY = "window-cleaning";

function newState(overrides: Partial<Parameters<typeof createInitialState>[0]> = {}): GameState {
  return createInitialState({
    seed: "sales-test",
    playerCompanyId: COMPANY_ID,
    companyName: "Test Co",
    industryId: INDUSTRY,
    startingCash: 50_000,
    ...overrides,
  });
}

function withPrice(state: GameState, price: number): GameState {
  return setPrice(state, { companyId: COMPANY_ID, newPrice: price, day: state.day }).state;
}

function candidate(overrides: Partial<CandidateProfile> = {}): CandidateProfile {
  return {
    name: "Jordan Rivera",
    role: "Technician",
    skill: 90,
    personality: "diligent",
    ambition: 50,
    reliability: 90,
    wageExpectation: 150,
    ...overrides,
  };
}

describe("salesSystem: revenue generation", () => {
  it("generates matching revenue and cogs transactions when a cheap offer draws demand", () => {
    const referencePrice = getReferencePrice(INDUSTRY);
    const state = withPrice(newState(), referencePrice * 0.5);

    const result = tick(state);
    const revenueEvent = result.events.find(
      (e) => e.type === "finance.transactionRecorded" && e.category === "revenue",
    );
    const cogsEvent = result.events.find(
      (e) => e.type === "finance.transactionRecorded" && e.category === "cogs",
    );
    const summary = result.events.find((e) => e.type === "sales.daySummary");

    expect(summary).toBeDefined();
    if (summary?.type === "sales.daySummary") {
      expect(summary.fulfilled).toBeGreaterThan(0);
      if (revenueEvent?.type === "finance.transactionRecorded") {
        expect(revenueEvent.amount).toBeCloseTo(summary.fulfilled * referencePrice * 0.5, 6);
        expect(revenueEvent.cashImpact).toBeCloseTo(revenueEvent.amount, 6);
      } else {
        throw new Error("expected a revenue transaction");
      }
      expect(cogsEvent).toBeDefined();
    }
  });

  it("caps fulfilled sales at capacity when an irresistible price creates excess demand", () => {
    const referencePrice = getReferencePrice(INDUSTRY);
    // Absurdly cheap: demand should vastly exceed the solo-founder capacity.
    const state = withPrice(newState(), referencePrice * 0.01);

    const result = tick(state);
    const summary = result.events.find((e) => e.type === "sales.daySummary");
    expect(summary).toBeDefined();
    if (summary?.type === "sales.daySummary") {
      expect(summary.demand).toBeGreaterThan(summary.capacity);
      expect(summary.fulfilled).toBe(summary.capacity);
      expect(summary.lostSales).toBe(summary.demand - summary.capacity);
    }
  });

  it("a fairly priced business earns meaningfully more over time than a wildly overpriced one", () => {
    const referencePrice = getReferencePrice(INDUSTRY);
    const fair = advanceDays(withPrice(newState(), referencePrice), 60).state;
    const overpriced = advanceDays(withPrice(newState(), referencePrice * 60), 60).state;

    expect(fair.companies[0].cash).toBeGreaterThan(overpriced.companies[0].cash);
  });
});

describe("salesSystem: quality effect on demand", () => {
  it("a higher-quality (skilled) team generates more demand than a solo founder at the same price", () => {
    const referencePrice = getReferencePrice(INDUSTRY);
    // Price high enough that demand isn't already capacity-saturated for
    // either scenario, so the quality difference actually shows through.
    const price = referencePrice * 3;

    const solo = withPrice(newState(), price);
    const staffed = withPrice(
      hireEmployee(newState(), { companyId: COMPANY_ID, candidate: candidate(), offeredWage: 150, day: 0 }, "emp_1")
        .state,
      price,
    );

    const soloDemand = tick(solo).events.find((e) => e.type === "sales.daySummary");
    const staffedDemand = tick(staffed).events.find((e) => e.type === "sales.daySummary");

    expect(soloDemand?.type).toBe("sales.daySummary");
    expect(staffedDemand?.type).toBe("sales.daySummary");
    if (soloDemand?.type === "sales.daySummary" && staffedDemand?.type === "sales.daySummary") {
      expect(staffedDemand.quality).toBeGreaterThan(soloDemand.quality);
      expect(staffedDemand.demand).toBeGreaterThan(soloDemand.demand);
    }
  });
});

describe("salesSystem: reputation drift", () => {
  it("reputation rises over time when the offer is a great deal (high satisfaction)", () => {
    const referencePrice = getReferencePrice(INDUSTRY);
    const staffed = hireEmployee(
      newState(),
      { companyId: COMPANY_ID, candidate: candidate(), offeredWage: 150, day: 0 },
      "emp_1",
    ).state;
    const state = withPrice(staffed, referencePrice * 0.6);

    const result = advanceDays(state, 60);
    expect(result.state.companies[0].brandReputation).toBeGreaterThan(50);
  });

  it("reputation falls over time from an overpriced, low-quality offer", () => {
    // Priced high enough to badly hurt satisfaction but not so high that
    // demand rounds all the way to zero every day — an extreme price (e.g.
    // 5x reference) gets zero customers at all, which means zero signal
    // either way (no fulfilled sales, no lost sales, no reputation change).
    const referencePrice = getReferencePrice(INDUSTRY);
    const state = withPrice(newState(), referencePrice * 2);

    const result = advanceDays(state, 60);
    expect(result.state.companies[0].brandReputation).toBeLessThan(50);
  });
});

describe("salesSystem: reviews", () => {
  it("posts at least some reviews over many days of fulfilled sales", () => {
    const referencePrice = getReferencePrice(INDUSTRY);
    const state = withPrice(newState(), referencePrice * 0.6);

    const result = advanceDays(state, 120);
    const reviews = result.events.filter((e) => e.type === "sales.reviewPosted");
    expect(reviews.length).toBeGreaterThan(0);
  });
});

describe("salesSystem + financeSystem: revenue is taxable", () => {
  it("emits a taxExpense transaction once real revenue makes pretax income positive", () => {
    const referencePrice = getReferencePrice(INDUSTRY);
    // Cheap enough to guarantee capacity-bound fulfillment, comfortably
    // profitable after overhead/cogs for a window-cleaning company.
    const state = withPrice(newState(), referencePrice * 0.8);

    const result = tick(state);
    const taxEvent = result.events.find(
      (e) => e.type === "finance.transactionRecorded" && e.category === "taxExpense",
    );
    expect(taxEvent).toBeDefined();
  });
});

describe("salesSystem: balance sheet invariant", () => {
  it("stays balanced through many days of real sales activity", () => {
    const referencePrice = getReferencePrice(INDUSTRY);
    let state = withPrice(newState(), referencePrice);
    state = hireEmployee(
      state,
      { companyId: COMPANY_ID, candidate: candidate(), offeredWage: 150, day: state.day },
      "emp_1",
    ).state;

    state = advanceDays(state, 200).state;

    const company = state.companies[0];
    const sheet = buildBalanceSheet(company, state.loans, state.fixedAssets, state.day);
    expect(sheet.totalAssets).toBeCloseTo(sheet.totalLiabilities + sheet.totalEquity, 4);
  });
});
