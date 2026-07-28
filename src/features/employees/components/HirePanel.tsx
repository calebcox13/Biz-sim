"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { formatCurrency } from "@/lib/format";
import { useCandidatePoolQuery, useHireEmployeeMutation } from "@/features/employees/api/useEmployees";
import type { CandidateProfile } from "@/lib/api/employees";

function CandidateRow({
  gameSessionId,
  companyId,
  candidate,
}: {
  gameSessionId: string;
  companyId: string;
  candidate: CandidateProfile;
}) {
  const hire = useHireEmployeeMutation(gameSessionId);
  const [offer, setOffer] = useState(Math.round(candidate.wageExpectation));

  async function handleHire() {
    await hire.mutateAsync({ companyId, candidate, offeredWage: offer });
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-card-border p-3">
      <div className="flex items-start justify-between">
        <div>
          <p className="font-medium">{candidate.name}</p>
          <p className="text-xs text-muted">
            {candidate.role} · {candidate.personality} · skill {Math.round(candidate.skill)} · reliability{" "}
            {Math.round(candidate.reliability)}
          </p>
        </div>
        <p className="text-sm text-muted">expects {formatCurrency(candidate.wageExpectation)}/day</p>
      </div>
      <div className="flex items-end gap-2">
        <label className="flex flex-col gap-1 text-xs flex-1">
          <span>Offer (daily)</span>
          <input
            type="number"
            min={1}
            step="any"
            className="rounded-md border border-card-border bg-background px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-accent"
            value={offer}
            onChange={(e) => setOffer(Number(e.target.value))}
          />
        </label>
        <Button onClick={handleHire} disabled={hire.isPending || offer <= 0}>
          {hire.isPending ? "Hiring…" : "Hire"}
        </Button>
      </div>
      {hire.isError && <p className="text-xs text-danger">{(hire.error as Error).message}</p>}
    </div>
  );
}

export function HirePanel({ gameSessionId, companyId }: { gameSessionId: string; companyId: string }) {
  const [role, setRole] = useState("General Staff");
  const [searchedRole, setSearchedRole] = useState<string | null>(null);

  const candidates = useCandidatePoolQuery(gameSessionId, searchedRole ?? role, searchedRole !== null);

  return (
    <Card className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">Hire</h3>
      <div className="flex items-end gap-2">
        <label className="flex flex-col gap-1 text-xs flex-1">
          <span>Role you&apos;re hiring for</span>
          <input
            className="rounded-md border border-card-border bg-background px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-accent"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            maxLength={80}
          />
        </label>
        <Button variant="secondary" onClick={() => setSearchedRole(role)} disabled={!role.trim()}>
          Find candidates
        </Button>
      </div>

      {candidates.isPending && searchedRole !== null && (
        <p className="text-sm text-muted">Looking for candidates…</p>
      )}
      {candidates.isError && (
        <p className="text-sm text-danger">{(candidates.error as Error).message}</p>
      )}
      {candidates.data && (
        <div className="flex flex-col gap-2">
          {candidates.data.map((candidate, i) => (
            <CandidateRow
              key={`${candidate.name}-${i}`}
              gameSessionId={gameSessionId}
              companyId={companyId}
              candidate={candidate}
            />
          ))}
        </div>
      )}
    </Card>
  );
}
