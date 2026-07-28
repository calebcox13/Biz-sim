import { Card } from "@/components/ui/Card";
import { clsx } from "@/lib/clsx";

export interface StatTileProps {
  label: string;
  value: string;
  tone?: "neutral" | "positive" | "negative";
}

const TONE_CLASSES: Record<NonNullable<StatTileProps["tone"]>, string> = {
  neutral: "text-foreground",
  positive: "text-success",
  negative: "text-danger",
};

export function StatTile({ label, value, tone = "neutral" }: StatTileProps) {
  return (
    <Card className="flex flex-col gap-1">
      <span className="text-xs font-medium uppercase tracking-wide text-muted">{label}</span>
      <span className={clsx("text-2xl font-semibold tabular-nums", TONE_CLASSES[tone])}>
        {value}
      </span>
    </Card>
  );
}
