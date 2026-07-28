"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { formatCurrency } from "@/lib/format";
import { getReferencePrice } from "@/engine";
import { useSetPriceMutation } from "@/features/market/api/useMarket";

export function PriceForm({
  gameSessionId,
  companyId,
  currentPrice,
  industryId,
}: {
  gameSessionId: string;
  companyId: string;
  currentPrice: number;
  industryId: string;
}) {
  const setPrice = useSetPriceMutation(gameSessionId);
  const [price, setPriceInput] = useState(currentPrice);
  const referencePrice = getReferencePrice(industryId);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (price <= 0) return;
    await setPrice.mutateAsync({ companyId, newPrice: price });
  }

  return (
    <Card>
      <h3 className="text-sm font-semibold mb-3">Pricing</h3>
      <p className="text-sm text-muted mb-3">
        Current price: <span className="text-foreground font-medium">{formatCurrency(currentPrice)}</span>
        {" · "}Market reference: {formatCurrency(referencePrice)}
      </p>
      <form onSubmit={handleSubmit} className="flex items-end gap-2">
        <label className="flex flex-col gap-1.5 text-sm flex-1">
          <span className="font-medium">New price</span>
          <input
            type="number"
            min={0.01}
            step="any"
            className="rounded-md border border-card-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent"
            value={price}
            onChange={(e) => setPriceInput(Number(e.target.value))}
          />
        </label>
        <Button type="submit" variant="secondary" disabled={setPrice.isPending || price <= 0}>
          {setPrice.isPending ? "Saving…" : "Update price"}
        </Button>
      </form>
      {setPrice.isError && (
        <p className="text-sm text-danger mt-2">{(setPrice.error as Error).message}</p>
      )}
    </Card>
  );
}
