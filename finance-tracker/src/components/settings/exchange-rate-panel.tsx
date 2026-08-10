"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Label, Select } from "@/components/ui/primitives";
import { setManualExchangeRate, listExchangeRates } from "@/actions/settings";
import { CURRENCIES } from "@/lib/money";

interface RateRow {
  id: string;
  date: Date;
  fromCurrency: string;
  toCurrency: string;
  rate: number;
  source: string;
}

export function ExchangeRatePanel({ baseCurrency, initialRates }: { baseCurrency: string; initialRates: RateRow[] }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const [rates, setRates] = useState(initialRates);
  const [currency, setCurrency] = useState(initialRates[0]?.fromCurrency ?? CURRENCIES.find((c) => c !== baseCurrency) ?? "USD");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [rate, setRate] = useState("");

  async function refresh(c: string) {
    const r = await listExchangeRates(c);
    setRates(r.filter((row) => row.fromCurrency === c && row.toCurrency === baseCurrency));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      await setManualExchangeRate(currency, baseCurrency, date, Number(rate));
      await refresh(currency);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <div className="w-32">
          <Label>Currency</Label>
          <Select value={currency} onChange={(e) => { setCurrency(e.target.value); refresh(e.target.value); }}>
            {CURRENCIES.filter((c) => c !== baseCurrency).map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </div>
        <div className="w-40">
          <Label>Date</Label>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="w-40">
          <Label>1 {currency} = ? {baseCurrency}</Label>
          <Input type="number" step="0.0001" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="e.g. 0.92" required />
        </div>
        <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Saving..." : "Set manual rate"}</Button>
      </form>

      {rates.length > 0 && (
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[var(--text-muted)]">
              <th className="pb-1.5 font-medium">Date</th>
              <th className="pb-1.5 font-medium">Rate</th>
              <th className="pb-1.5 font-medium">Source</th>
            </tr>
          </thead>
          <tbody>
            {rates.slice(0, 10).map((r) => (
              <tr key={r.id} className="border-t border-[var(--border-strong)]">
                <td className="py-1.5">{r.date.toLocaleDateString()}</td>
                <td className="py-1.5 tabular-nums">{r.rate.toFixed(4)}</td>
                <td className="py-1.5 text-[var(--text-muted)]">{r.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
