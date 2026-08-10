"use client";

import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { formatMoney, fromMinorUnits } from "@/lib/money";

export interface NetWorthPoint {
  date: Date;
  netWorth: number; // minor units
}

export function NetWorthLineChart({ data, currency }: { data: NetWorthPoint[]; currency: string }) {
  const chartData = data.map((d) => ({
    label: d.date.toLocaleDateString("en-US", { month: "short", year: "2-digit" }),
    netWorth: fromMinorUnits(d.netWorth, currency),
  }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="netWorthFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--series-1)" stopOpacity={0.25} />
              <stop offset="100%" stopColor="var(--series-1)" stopOpacity={0} />
            </linearGradient>
          </defs>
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
            contentStyle={{ background: "var(--surface-1)", border: "1px solid var(--border-strong)", borderRadius: 8, fontSize: 12 }}
            formatter={(value) => [formatMoney(Number(value ?? 0) * 100, currency), "Net worth"]}
          />
          <Area type="monotone" dataKey="netWorth" stroke="var(--series-1)" strokeWidth={2} fill="url(#netWorthFill)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
