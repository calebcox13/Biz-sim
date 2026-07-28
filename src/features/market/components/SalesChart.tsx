"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency } from "@/lib/format";

export interface SalesChartPoint {
  day: number;
  demand: number;
  fulfilled: number;
  revenue: number;
}

export function SalesChart({ data }: { data: SalesChartPoint[] }) {
  if (data.length < 2) {
    return (
      <p className="text-sm text-muted py-12 text-center">
        Advance a few days to start charting sales.
      </p>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--card-border)" />
        <XAxis dataKey="day" stroke="var(--muted)" fontSize={12} />
        <YAxis yAxisId="customers" stroke="var(--muted)" fontSize={12} />
        <YAxis
          yAxisId="revenue"
          orientation="right"
          stroke="var(--muted)"
          fontSize={12}
          tickFormatter={(v: number) => `$${v}`}
        />
        <Tooltip
          formatter={(value, name) =>
            name === "Revenue" ? formatCurrency(Number(value)) : value
          }
          contentStyle={{
            background: "var(--card)",
            border: "1px solid var(--card-border)",
            borderRadius: 8,
          }}
        />
        <Legend />
        <Bar yAxisId="revenue" dataKey="revenue" name="Revenue" fill="#37c56f" opacity={0.35} />
        <Line
          yAxisId="customers"
          type="monotone"
          dataKey="demand"
          name="Demand"
          stroke="#f0a020"
          dot={false}
          strokeWidth={2}
        />
        <Line
          yAxisId="customers"
          type="monotone"
          dataKey="fulfilled"
          name="Fulfilled"
          stroke="#6f8cff"
          dot={false}
          strokeWidth={2}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
