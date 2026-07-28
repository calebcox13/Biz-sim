"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useBuyEquipmentMutation } from "@/features/finance/api/useFinance";

export function BuyEquipmentForm({
  gameSessionId,
  companyId,
}: {
  gameSessionId: string;
  companyId: string;
}) {
  const buyEquipment = useBuyEquipmentMutation(gameSessionId);
  const [name, setName] = useState("");
  const [cost, setCost] = useState(2000);
  const [usefulLifeDays, setUsefulLifeDays] = useState(730);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName || cost <= 0 || usefulLifeDays <= 0) return;
    await buyEquipment.mutateAsync({ companyId, name: trimmedName, cost, usefulLifeDays });
    setName("");
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Name</span>
        <input
          className="rounded-md border border-card-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Cleaning van"
          maxLength={80}
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Cost</span>
          <input
            type="number"
            min={1}
            step="any"
            className="rounded-md border border-card-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent"
            value={cost}
            onChange={(e) => setCost(Number(e.target.value))}
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Useful life (days)</span>
          <input
            type="number"
            min={1}
            step="any"
            className="rounded-md border border-card-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent"
            value={usefulLifeDays}
            onChange={(e) => setUsefulLifeDays(Number(e.target.value))}
          />
        </label>
      </div>

      <Button
        type="submit"
        variant="secondary"
        disabled={buyEquipment.isPending || !name.trim() || cost <= 0}
      >
        {buyEquipment.isPending ? "Purchasing…" : "Buy equipment"}
      </Button>

      {buyEquipment.isError && (
        <p className="text-sm text-danger">{(buyEquipment.error as Error).message}</p>
      )}
    </form>
  );
}
