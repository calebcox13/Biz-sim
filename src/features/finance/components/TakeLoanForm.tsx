"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { formatPercent } from "@/lib/format";
import { computeLoanOfferRate } from "@/engine";
import { useTakeLoanMutation } from "@/features/finance/api/useFinance";

const TERM_OPTIONS = [
  { label: "6 months", days: 182 },
  { label: "1 year", days: 365 },
  { label: "3 years", days: 1095 },
];

export function TakeLoanForm({
  gameSessionId,
  companyId,
  currentInterestRate,
}: {
  gameSessionId: string;
  companyId: string;
  currentInterestRate: number;
}) {
  const takeLoan = useTakeLoanMutation(gameSessionId);
  const [amount, setAmount] = useState(5000);
  const [termDays, setTermDays] = useState(TERM_OPTIONS[1].days);
  const offerRate = computeLoanOfferRate(currentInterestRate);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (amount <= 0) return;
    await takeLoan.mutateAsync({ companyId, amount, termDays });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Amount</span>
        <input
          type="number"
          min={1}
          step="any"
          className="rounded-md border border-card-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent"
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
        />
      </label>

      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Term</span>
        <select
          className="rounded-md border border-card-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent"
          value={termDays}
          onChange={(e) => setTermDays(Number(e.target.value))}
        >
          {TERM_OPTIONS.map((option) => (
            <option key={option.days} value={option.days}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      <p className="text-xs text-muted">
        Rate at signing: {formatPercent(offerRate)} (current base rate + risk spread), fixed for the
        life of the loan.
      </p>

      <Button type="submit" variant="secondary" disabled={takeLoan.isPending || amount <= 0}>
        {takeLoan.isPending ? "Submitting…" : "Take loan"}
      </Button>

      {takeLoan.isError && <p className="text-sm text-danger">{(takeLoan.error as Error).message}</p>}
    </form>
  );
}
