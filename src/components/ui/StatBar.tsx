import { clsx } from "@/lib/clsx";

export interface StatBarProps {
  label: string;
  value: number; // 0..100
  /** When true, a higher value is bad (e.g. stress) and coloring inverts. */
  invert?: boolean;
}

function toneClass(value: number, invert: boolean): string {
  const good = invert ? value <= 40 : value >= 60;
  const bad = invert ? value >= 70 : value <= 30;
  if (good) return "bg-success";
  if (bad) return "bg-danger";
  return "bg-accent";
}

export function StatBar({ label, value, invert = false }: StatBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted">{label}</span>
        <span className="tabular-nums">{Math.round(clamped)}</span>
      </div>
      <div className="h-1.5 rounded-full bg-card-border overflow-hidden">
        <div
          className={clsx("h-full rounded-full", toneClass(clamped, invert))}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
