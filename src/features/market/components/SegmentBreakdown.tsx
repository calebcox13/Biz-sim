import { Card } from "@/components/ui/Card";
import { formatCurrency, formatPercent } from "@/lib/format";
import { SEGMENT_ARCHETYPES, getReferencePrice, segmentReferencePrice } from "@/engine";

/** Segment math is pure data derived from industryId (see
 *  engine/market/segments.ts) — no API round-trip needed to show the
 *  player who they're selling to. */
export function SegmentBreakdown({ industryId }: { industryId: string }) {
  const industryReferencePrice = getReferencePrice(industryId);

  return (
    <Card>
      <h3 className="text-sm font-semibold mb-3">Your market</h3>
      <div className="flex flex-col gap-3">
        {SEGMENT_ARCHETYPES.map((segment) => (
          <div key={segment.id} className="flex items-center justify-between text-sm">
            <div>
              <p className="font-medium">{segment.name}</p>
              <p className="text-xs text-muted">
                {formatPercent(segment.populationShare)} of the market · expects ~
                {formatCurrency(segmentReferencePrice(segment, industryReferencePrice))}
              </p>
            </div>
            <div className="text-right text-xs text-muted">
              <p>Price sensitivity {Math.round(segment.priceSensitivity * 100)}%</p>
              <p>Quality sensitivity {Math.round(segment.qualitySensitivity * 100)}%</p>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
