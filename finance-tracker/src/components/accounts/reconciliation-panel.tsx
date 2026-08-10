"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Label, Badge } from "@/components/ui/primitives";
import { MoneyText } from "@/components/ui/money-text";
import { reconcileAccount } from "@/actions/reconciliation";
import { formatMoney } from "@/lib/money";
import { CheckCircle2, AlertTriangle } from "lucide-react";

interface ReconciliationRow {
  id: string;
  asOfDate: Date;
  bankBalance: number;
  appBalance: number;
  difference: number;
  status: string;
  notes: string | null;
}

export function ReconciliationPanel({
  accountId,
  currency,
  currentAppBalance,
  history,
}: {
  accountId: string;
  currency: string;
  currentAppBalance: number;
  history: ReconciliationRow[];
}) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const [bankBalance, setBankBalance] = useState("");
  const [asOfDate, setAsOfDate] = useState(new Date().toISOString().slice(0, 10));
  const [result, setResult] = useState<ReconciliationRow | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const r = await reconcileAccount(accountId, asOfDate, Number(bankBalance), undefined);
      setResult(r);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <div>
          <Label>Bank statement balance</Label>
          <Input type="number" step="0.01" value={bankBalance} onChange={(e) => setBankBalance(e.target.value)} required className="w-40" />
        </div>
        <div>
          <Label>As of date</Label>
          <Input type="date" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} className="w-40" />
        </div>
        <Button type="submit" disabled={pending}>{pending ? "Checking..." : "Reconcile"}</Button>
      </form>

      {result && (
        <div className="rounded-lg border border-[var(--border-strong)] p-4">
          <div className="grid grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-xs text-[var(--text-muted)]">Bank balance</p>
              <p className="tabular-nums font-medium">{formatMoney(result.bankBalance, currency)}</p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">App balance</p>
              <p className="tabular-nums font-medium">{formatMoney(result.appBalance, currency)}</p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">Difference</p>
              <MoneyText minor={result.difference} currency={currency} className="font-medium" />
            </div>
          </div>
          <div className="mt-3">
            {result.status === "RECONCILED" ? (
              <Badge tone="good"><CheckCircle2 size={12} /> Reconciled</Badge>
            ) : (
              <Badge tone="critical"><AlertTriangle size={12} /> Difference found — review recent transactions for missing or duplicate entries.</Badge>
            )}
          </div>
        </div>
      )}

      <div>
        <p className="mb-2 text-xs font-medium text-[var(--text-muted)]">Current app balance: {formatMoney(currentAppBalance, currency)}</p>
        {history.length > 0 && (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[var(--text-muted)]">
                <th className="pb-2 font-medium">Date</th>
                <th className="pb-2 font-medium">Bank</th>
                <th className="pb-2 font-medium">App</th>
                <th className="pb-2 font-medium">Difference</th>
                <th className="pb-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id} className="border-t border-[var(--border-strong)]">
                  <td className="py-2 text-[var(--text-secondary)]">{h.asOfDate.toLocaleDateString()}</td>
                  <td className="py-2 tabular-nums">{formatMoney(h.bankBalance, currency)}</td>
                  <td className="py-2 tabular-nums">{formatMoney(h.appBalance, currency)}</td>
                  <td className="py-2 tabular-nums">{formatMoney(h.difference, currency)}</td>
                  <td className="py-2">
                    {h.status === "RECONCILED" ? <Badge tone="good">Reconciled</Badge> : <Badge tone="critical">Difference</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
