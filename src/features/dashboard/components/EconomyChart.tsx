"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface EconomyChartPoint {
  day: number;
  inflationRate: number;
  interestRate: number;
  unemploymentRate: number;
}

export function EconomyChart({ data }: { data: EconomyChartPoint[] }) {
  if (data.length < 2) {
    return (
      <p className="text-sm text-muted py-12 text-center">
        Advance a few days to start charting the economy.
      </p>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--card-border)" />
        <XAxis dataKey="day" stroke="var(--muted)" fontSize={12} />
        <YAxis
          stroke="var(--muted)"
          fontSize={12}
          tickFormatter={(v: number) => `${(v * 100).toFixed(0)}%`}
        />
        <Tooltip
          formatter={(value) => `${(Number(value) * 100).toFixed(2)}%`}
          contentStyle={{
            background: "var(--card)",
            border: "1px solid var(--card-border)",
            borderRadius: 8,
          }}
        />
        <Legend />
        <Line type="monotone" dataKey="inflationRate" name="Inflation" stroke="#f0a020" dot={false} strokeWidth={2} />
        <Line type="monotone" dataKey="interestRate" name="Interest" stroke="#6f8cff" dot={false} strokeWidth={2} />
        <Line type="monotone" dataKey="unemploymentRate" name="Unemployment" stroke="#f0555f" dot={false} strokeWidth={2} />
      </LineChart>
    </ResponsiveContainer>
  );
}
