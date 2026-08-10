"use client";

import { useState } from "react";
import clsx from "clsx";
import { MoneyText } from "@/components/ui/money-text";
import { EmptyState, Badge } from "@/components/ui/primitives";
import { Inbox, ArrowLeftRight, Repeat } from "lucide-react";
import { formatMoney } from "@/lib/money";
import type { TransactionRowDto } from "./types";
import { TransactionDrawer } from "./transaction-drawer";

export function TransactionsTable({
  transactions,
  categories,
}: {
  transactions: TransactionRowDto[];
  categories: { id: string; name: string }[];
}) {
  const [selected, setSelected] = useState<TransactionRowDto | null>(null);

  if (transactions.length === 0) {
    return (
      <EmptyState
        icon={<Inbox size={28} />}
        title="No transactions match these filters"
        description="Try widening the date range or clearing a filter."
      />
    );
  }

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-[var(--border-strong)] bg-[var(--surface-1)]">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border-strong)] text-left text-xs text-[var(--text-muted)]">
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Merchant</th>
              <th className="hidden px-4 py-3 font-medium sm:table-cell">Category</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell">Account</th>
              <th className="px-4 py-3 font-medium text-right">Amount</th>
              <th className="hidden px-4 py-3 font-medium text-right lg:table-cell">Base amount</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr
                key={t.id}
                onClick={() => setSelected(t)}
                className="cursor-pointer border-b border-[var(--border-strong)] last:border-b-0 hover:bg-[var(--surface-2)]"
              >
                <td className="whitespace-nowrap px-4 py-3 text-[var(--text-secondary)]">
                  {new Date(t.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[var(--text-primary)]">
                      {t.merchant ?? t.normalizedDescription ?? t.originalDescription}
                    </span>
                    {t.transferId && (
                      <span title="Linked transfer">
                        <ArrowLeftRight size={12} className="text-[var(--text-muted)]" />
                      </span>
                    )}
                    {t.recurringSeriesId && <Repeat size={12} className="text-[var(--text-muted)]" />}
                  </div>
                  <p className="text-xs text-[var(--text-muted)] sm:hidden">
                    {t.account.name}{t.category ? ` · ${t.category.name}` : ""}
                  </p>
                  {t.tags.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {t.tags.map((tag) => (
                        <Badge key={tag} className="px-1.5 py-0 text-[10px]">{tag}</Badge>
                      ))}
                    </div>
                  )}
                </td>
                <td className="hidden px-4 py-3 text-[var(--text-secondary)] sm:table-cell">
                  {t.category ? (t.category.parentName ? `${t.category.parentName} · ${t.category.name}` : t.category.name) : (
                    <span className="text-[var(--text-muted)]">Uncategorized</span>
                  )}
                </td>
                <td className="hidden px-4 py-3 text-[var(--text-secondary)] md:table-cell">{t.account.name}</td>
                <td className="px-4 py-3 text-right">
                  <MoneyText minor={t.amount} currency={t.currency} />
                </td>
                <td className={clsx("hidden px-4 py-3 text-right text-xs text-[var(--text-muted)] lg:table-cell")}>
                  {t.baseAmount != null && t.baseCurrency && t.baseCurrency !== t.currency
                    ? formatMoney(t.baseAmount, t.baseCurrency)
                    : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <TransactionDrawer key={selected?.id ?? "none"} transaction={selected} categories={categories} onClose={() => setSelected(null)} />
    </>
  );
}
