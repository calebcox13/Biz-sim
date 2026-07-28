import { formatCurrency } from "@/lib/format";
import { clsx } from "@/lib/clsx";

export interface StatementRow {
  label: string;
  value: number;
  emphasis?: boolean;
  negative?: boolean;
}

export function StatementTable({ rows }: { rows: StatementRow[] }) {
  return (
    <dl className="flex flex-col gap-1.5 text-sm">
      {rows.map((row) => (
        <div
          key={row.label}
          className={clsx(
            "flex items-center justify-between",
            row.emphasis && "border-t border-card-border pt-1.5 mt-0.5 font-semibold",
          )}
        >
          <dt className="text-muted">{row.label}</dt>
          <dd
            className={clsx(
              "tabular-nums",
              row.negative ?? row.value < 0 ? "text-danger" : undefined,
            )}
          >
            {formatCurrency(row.value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
