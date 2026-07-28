"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StatTile } from "@/components/ui/StatTile";
import { formatCurrency, formatCyclePhase, formatPercent } from "@/lib/format";
import { useAdvanceDayMutation, useGameQuery } from "@/features/dashboard/api/useGame";
import { useDashboardUiStore, type AdvanceStep } from "@/stores/dashboardUiStore";
import { EconomyChart, type EconomyChartPoint } from "@/features/dashboard/components/EconomyChart";
import { FinancePanel } from "@/features/finance/components/FinancePanel";
import { EmployeesPanel } from "@/features/employees/components/EmployeesPanel";
import { MarketPanel } from "@/features/market/components/MarketPanel";
import type { SalesChartPoint } from "@/features/market/components/SalesChart";
import { clsx } from "@/lib/clsx";

const ADVANCE_STEPS: AdvanceStep[] = [1, 7, 30];
const TABS = ["Overview", "Finance", "Employees", "Market"] as const;
type Tab = (typeof TABS)[number];

export function Dashboard({ gameSessionId }: { gameSessionId: string }) {
  const gameQuery = useGameQuery(gameSessionId);
  const advanceDay = useAdvanceDayMutation(gameSessionId);
  const advanceStep = useDashboardUiStore((s) => s.advanceStep);
  const setAdvanceStep = useDashboardUiStore((s) => s.setAdvanceStep);
  const [history, setHistory] = useState<EconomyChartPoint[]>([]);
  const [salesHistory, setSalesHistory] = useState<SalesChartPoint[]>([]);
  const [tab, setTab] = useState<Tab>("Overview");

  if (gameQuery.isPending) {
    return <p className="p-8 text-sm text-muted">Loading company…</p>;
  }

  if (gameQuery.isError) {
    return <p className="p-8 text-sm text-danger">{(gameQuery.error as Error).message}</p>;
  }

  const game = gameQuery.data;
  const player = game.companies.find((c) => c.isPlayer);
  const playerLoans = game.loans.filter((l) => l.companyId === player?.id);
  const playerAssets = game.fixedAssets.filter((a) => a.companyId === player?.id);
  const playerEmployees = game.employees.filter((e) => e.companyId === player?.id);

  async function handleAdvance() {
    const result = await advanceDay.mutateAsync(advanceStep);
    const points = result.events
      .filter((e) => e.type === "economy.rateUpdated")
      .map((e) => ({
        day: e.day,
        inflationRate: e.inflationRate,
        interestRate: e.interestRate,
        unemploymentRate: e.unemploymentRate,
      }));
    setHistory((prev) => [...prev, ...points]);

    const salesPoints = result.events
      .filter(
        (e): e is Extract<typeof e, { type: "sales.daySummary" }> =>
          e.type === "sales.daySummary" && e.companyId === player?.id,
      )
      .map((e) => ({ day: e.day, demand: e.demand, fulfilled: e.fulfilled, revenue: e.revenue }));
    setSalesHistory((prev) => [...prev, ...salesPoints]);
  }

  return (
    <div className="flex flex-col gap-6 p-6 max-w-6xl mx-auto w-full">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{player?.name ?? "Company"}</h1>
          <p className="text-sm text-muted">
            Day {game.day} · {formatCyclePhase(game.economy.cyclePhase)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-card-border overflow-hidden">
            {ADVANCE_STEPS.map((step) => (
              <button
                key={step}
                onClick={() => setAdvanceStep(step)}
                className={`px-3 py-2 text-sm font-medium ${
                  advanceStep === step ? "bg-accent text-accent-foreground" : "hover:bg-card-border/40"
                }`}
              >
                +{step}d
              </button>
            ))}
          </div>
          <Button onClick={handleAdvance} disabled={advanceDay.isPending}>
            {advanceDay.isPending ? "Advancing…" : "Advance"}
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatTile
          label="Cash"
          value={formatCurrency(player?.cash ?? 0)}
          tone={(player?.cash ?? 0) < 0 ? "negative" : "positive"}
        />
        <StatTile label="Brand Reputation" value={(player?.brandReputation ?? 0).toFixed(0)} />
        <StatTile label="Inflation" value={formatPercent(game.economy.inflationRate)} />
        <StatTile label="Interest Rate" value={formatPercent(game.economy.interestRate)} />
        <StatTile label="Unemployment" value={formatPercent(game.economy.unemploymentRate)} />
        <StatTile label="Cycle Phase" value={formatCyclePhase(game.economy.cyclePhase)} />
        <StatTile label="Day" value={String(game.day)} />
        <StatTile label="Industry" value={player?.industryId ?? "—"} />
      </div>

      <div className="flex gap-1 border-b border-card-border">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={clsx(
              "px-3 py-2 text-sm font-medium border-b-2 -mb-px",
              tab === t ? "border-accent text-foreground" : "border-transparent text-muted",
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Overview" && (
        <Card>
          <h2 className="text-sm font-semibold mb-2">Economy</h2>
          <EconomyChart data={history} />
        </Card>
      )}

      {tab === "Finance" && player && (
        <FinancePanel
          gameSessionId={gameSessionId}
          companyId={player.id}
          currentDay={game.day}
          currentInterestRate={game.economy.interestRate}
          loans={playerLoans}
          fixedAssets={playerAssets}
        />
      )}

      {tab === "Employees" && player && (
        <EmployeesPanel
          gameSessionId={gameSessionId}
          companyId={player.id}
          employees={playerEmployees}
        />
      )}

      {tab === "Market" && player && (
        <MarketPanel
          gameSessionId={gameSessionId}
          companyId={player.id}
          currentPrice={player.price}
          industryId={player.industryId}
          brandReputation={player.brandReputation}
          salesHistory={salesHistory}
        />
      )}

      {advanceDay.isError && (
        <p className="text-sm text-danger">{(advanceDay.error as Error).message}</p>
      )}
    </div>
  );
}
