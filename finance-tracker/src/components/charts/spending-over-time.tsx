"use client";

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { formatMoney, fromMinorUnits } from "@/lib/money";
import type { MonthBucket } from "@/lib/analytics";

function monthLabel(label: string): string {
  const [y, m] = label.split("-");
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("en-US", { month: "short" });
}

export function SpendingOverTimeChart({ data, currency }: { data: MonthBucket[]; currency: string }) {
  const chartData = data.map((d) => ({
    label: monthLabel(d.label),
    Income: fromMinorUnits(d.income, currency),
    Expenses: fromMinorUnits(d.expenses, currency),
  }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} barGap={4} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border-strong)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--text-muted)", fontSize: 12 }}
            tickFormatter={(v) => formatMoney(v * 100, currency, { compact: true })}
            width={64}
          />
          <Tooltip
            cursor={{ fill: "var(--surface-2)" }}
            contentStyle={{ background: "var(--surface-1)", border: "1px solid var(--border-strong)", borderRadius: 8, fontSize: 12 }}
            formatter={(value) => formatMoney(Number(value ?? 0) * 100, currency)}
          />
          <Legend wrapperStyle={{ fontSize: 12, color: "var(--text-secondary)" }} iconType="circle" iconSize={8} />
          <Bar dataKey="Income" fill="var(--series-3)" radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar dataKey="Expenses" fill="var(--series-8)" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
