"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { INDUSTRY_OPTIONS } from "@/engine/data/industries";
import { useCreateGameMutation } from "@/features/newGame/api/useCreateGame";

// Auth is deferred (docs/ARCHITECTURE.md §12) — every save is attributed to
// this fixed local-player identity until real accounts land in Phase 10.
const LOCAL_USER_EMAIL = "local-player@bizsim.local";

export function NewGameForm() {
  const router = useRouter();
  const createGame = useCreateGameMutation();
  const [companyName, setCompanyName] = useState("");
  const [industryId, setIndustryId] = useState(INDUSTRY_OPTIONS[0].id);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = companyName.trim();
    if (!trimmedName) return;

    const summary = await createGame.mutateAsync({
      userEmail: LOCAL_USER_EMAIL,
      slotName: trimmedName,
      companyName: trimmedName,
      industryId,
    });

    router.push(`/company/${summary.gameSessionId}`);
  }

  return (
    <Card className="w-full max-w-md">
      <h1 className="text-xl font-semibold mb-1">Start a company</h1>
      <p className="text-sm text-muted mb-6">
        Pick an industry and a name. Everything else — customers, competitors, the
        economy — is simulated from day one.
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Company name</span>
          <input
            className="rounded-md border border-card-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Sparkle Window Co."
            maxLength={80}
            required
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Industry</span>
          <select
            className="rounded-md border border-card-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent"
            value={industryId}
            onChange={(e) => setIndustryId(e.target.value)}
          >
            {INDUSTRY_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        </label>

        <Button type="submit" disabled={createGame.isPending || !companyName.trim()}>
          {createGame.isPending ? "Starting…" : "Start company"}
        </Button>

        {createGame.isError && (
          <p className="text-sm text-danger">{(createGame.error as Error).message}</p>
        )}
      </form>
    </Card>
  );
}
