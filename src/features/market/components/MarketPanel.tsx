"use client";

import { Card } from "@/components/ui/Card";
import { StatTile } from "@/components/ui/StatTile";
import { PriceForm } from "@/features/market/components/PriceForm";
import { SegmentBreakdown } from "@/features/market/components/SegmentBreakdown";
import { SalesChart, type SalesChartPoint } from "@/features/market/components/SalesChart";
import { ReviewsFeed } from "@/features/market/components/ReviewsFeed";

export function MarketPanel({
  gameSessionId,
  companyId,
  currentPrice,
  industryId,
  brandReputation,
  salesHistory,
}: {
  gameSessionId: string;
  companyId: string;
  currentPrice: number;
  industryId: string;
  brandReputation: number;
  salesHistory: SalesChartPoint[];
}) {
  const latest = salesHistory[salesHistory.length - 1];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatTile label="Today's Demand" value={latest ? String(latest.demand) : "—"} />
        <StatTile label="Today's Fulfilled" value={latest ? String(latest.fulfilled) : "—"} />
        <StatTile label="Today's Revenue" value={latest ? `$${Math.round(latest.revenue)}` : "—"} tone="positive" />
        <StatTile label="Brand Reputation" value={Math.round(brandReputation).toString()} />
      </div>

      <Card>
        <h3 className="text-sm font-semibold mb-2">Demand & revenue</h3>
        <SalesChart data={salesHistory} />
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <PriceForm
          gameSessionId={gameSessionId}
          companyId={companyId}
          currentPrice={currentPrice}
          industryId={industryId}
        />
        <SegmentBreakdown industryId={industryId} />
      </div>

      <ReviewsFeed gameSessionId={gameSessionId} companyId={companyId} />
    </div>
  );
}
