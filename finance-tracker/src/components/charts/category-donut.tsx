"use client";

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { colorForCategory } from "@/lib/colors";
import { formatMoney } from "@/lib/money";

export interface DonutDatum {
  id: string;
  name: string;
  amount: number; // minor units
}

export function CategoryDonut({ data, currency }: { data: DonutDatum[]; currency: string }) {
  const top = data.slice(0, 8);
  const rest = data.slice(8);
  const restTotal = rest.reduce((a, d) => a + d.amount, 0);
  const chartData = restTotal > 0 ? [...top, { id: "__other__", name: "Other", amount: restTotal }] : top;
  const total = chartData.reduce((a, d) => a + d.amount, 0);

  if (!chartData.length || total === 0) {
    return <div className="flex h-56 items-center justify-center text-sm text-[var(--text-muted)]">No spending in this period.</div>;
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="mx-auto h-56 w-56 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="amount"
              nameKey="name"
              innerRadius="62%"
              outerRadius="100%"
              paddingAngle={2}
              cornerRadius={3}
              stroke="var(--surface-1)"
              strokeWidth={2}
            >
              {chartData.map((d) => (
                <Cell key={d.id} fill={d.id === "__other__" ? "var(--text-muted)" : colorForCategory(d.id)} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                background: "var(--surface-1)",
                border: "1px solid var(--border-strong)",
                borderRadius: 8,
                fontSize: 12,
              }}
              formatter={(value, name) => [formatMoney(Number(value ?? 0), currency), String(name)]}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="min-w-0 flex-1 space-y-1.5">
        {chartData.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2 text-[var(--text-secondary)]">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: d.id === "__other__" ? "var(--text-muted)" : colorForCategory(d.id) }}
              />
              <span className="truncate">{d.name}</span>
            </span>
            <span className="shrink-0 whitespace-nowrap tabular-nums text-[var(--text-primary)]">
              {formatMoney(d.amount, currency)}
              <span className="ml-1.5 text-xs text-[var(--text-muted)]">
                {total > 0 ? Math.round((d.amount / total) * 100) : 0}%
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
