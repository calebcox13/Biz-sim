/** Risk premium small-business loans carry over the prevailing base rate. */
export const SMALL_BUSINESS_RISK_SPREAD = 0.04;

/**
 * Prices a new loan off the macro economy's current interest rate — one of
 * the "every variable interacts logically" links (docs/ARCHITECTURE.md
 * §1): a recession's higher base rate makes new borrowing more expensive
 * league-wide, not just for AI competitors.
 */
export function computeLoanOfferRate(
  baseInterestRate: number,
  spread: number = SMALL_BUSINESS_RISK_SPREAD,
): number {
  return Math.max(0, baseInterestRate + spread);
}

/**
 * Standard fixed-payment loan amortization, applied daily. Returns the
 * constant daily payment that fully retires `principal` over `termDays` at
 * `annualRate`, compounded daily (annualRate / 365).
 */
export function computeDailyLoanPayment(
  principal: number,
  annualRate: number,
  termDays: number,
): number {
  if (principal <= 0) throw new Error("computeDailyLoanPayment: principal must be positive");
  if (termDays <= 0) throw new Error("computeDailyLoanPayment: termDays must be positive");
  if (annualRate < 0) throw new Error("computeDailyLoanPayment: annualRate cannot be negative");

  const dailyRate = annualRate / 365;
  if (dailyRate === 0) return principal / termDays;

  return (principal * dailyRate) / (1 - Math.pow(1 + dailyRate, -termDays));
}
