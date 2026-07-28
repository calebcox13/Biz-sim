import { describe, expect, it } from "vitest";
import { computeDailyLoanPayment, computeLoanOfferRate } from "@/engine/finance/amortization";

describe("computeDailyLoanPayment", () => {
  it("at 0% interest, payment is simply principal / termDays", () => {
    const payment = computeDailyLoanPayment(3650, 0, 365);
    expect(payment).toBeCloseTo(10, 6);
  });

  it("fully amortizes the loan to ~0 remaining after termDays payments", () => {
    const principal = 25_000;
    const annualRate = 0.09;
    const termDays = 730;
    const dailyPayment = computeDailyLoanPayment(principal, annualRate, termDays);
    const dailyRate = annualRate / 365;

    let remaining = principal;
    for (let day = 0; day < termDays; day++) {
      const interest = remaining * dailyRate;
      const principalPortion = Math.min(dailyPayment - interest, remaining);
      remaining -= principalPortion;
    }

    expect(remaining).toBeCloseTo(0, 4);
  });

  it("higher rates produce a higher payment for the same principal/term", () => {
    const low = computeDailyLoanPayment(10_000, 0.03, 365);
    const high = computeDailyLoanPayment(10_000, 0.15, 365);
    expect(high).toBeGreaterThan(low);
  });

  it("rejects non-positive principal or term, or negative rate", () => {
    expect(() => computeDailyLoanPayment(0, 0.05, 365)).toThrow();
    expect(() => computeDailyLoanPayment(1000, 0.05, 0)).toThrow();
    expect(() => computeDailyLoanPayment(1000, -0.01, 365)).toThrow();
  });
});

describe("computeLoanOfferRate", () => {
  it("adds the risk spread to the base rate", () => {
    expect(computeLoanOfferRate(0.03, 0.04)).toBeCloseTo(0.07, 10);
  });

  it("never returns a negative rate even with a very negative base rate", () => {
    expect(computeLoanOfferRate(-0.5, 0.04)).toBe(0);
  });
});
