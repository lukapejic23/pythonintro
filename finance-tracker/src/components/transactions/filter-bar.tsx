"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { Search, X, Download } from "lucide-react";
import { Input, Select, Button } from "@/components/ui/primitives";

export interface FilterBarOptions {
  accounts: { id: string; name: string }[];
  categories: { id: string; name: string }[];
  tags: { id: string; name: string }[];
  currencies: string[];
}

const TYPE_OPTIONS = [
  { value: "", label: "All types" },
  { value: "EXPENSE", label: "Expense" },
  { value: "INCOME", label: "Income" },
  { value: "TRANSFER", label: "Transfer" },
  { value: "REFUND", label: "Refund" },
  { value: "FEE", label: "Fee" },
  { value: "INTEREST", label: "Interest" },
  { value: "CASH_WITHDRAWAL", label: "Cash withdrawal" },
];

export function FilterBar({ accounts, categories, tags, currencies }: FilterBarOptions) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();
  const [search, setSearch] = useState(searchParams.get("search") ?? "");

  function setParam(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    params.delete("page");
    startTransition(() => router.push(`${pathname}?${params.toString()}`));
  }

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    setParam("search", search);
  }

  const active = Array.from(searchParams.entries()).filter(([k]) => k !== "page");

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={submitSearch} className="relative min-w-[220px] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search merchant, description, notes..."
            className="pl-9"
          />
        </form>

        <div className="w-40">
          <Select value={searchParams.get("accountId") ?? ""} onChange={(e) => setParam("accountId", e.target.value)}>
            <option value="">All accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </Select>
        </div>

        <div className="w-40">
          <Select value={searchParams.get("categoryId") ?? ""} onChange={(e) => setParam("categoryId", e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </div>

        <div className="w-36">
          <Select value={searchParams.get("transactionType") ?? ""} onChange={(e) => setParam("transactionType", e.target.value)}>
            {TYPE_OPTIONS.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </Select>
        </div>

        <div className="w-32">
          <Select value={searchParams.get("currency") ?? ""} onChange={(e) => setParam("currency", e.target.value)}>
            <option value="">All currencies</option>
            {currencies.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
        </div>

        {tags.length > 0 && (
          <div className="w-32">
            <Select value={searchParams.get("tagId") ?? ""} onChange={(e) => setParam("tagId", e.target.value)}>
              <option value="">All tags</option>
              {tags.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </Select>
          </div>
        )}

        <div className="w-40">
          <Input type="date" value={searchParams.get("dateFrom") ?? ""} onChange={(e) => setParam("dateFrom", e.target.value)} />
        </div>
        <span className="text-xs text-[var(--text-muted)]">to</span>
        <div className="w-40">
          <Input type="date" value={searchParams.get("dateTo") ?? ""} onChange={(e) => setParam("dateTo", e.target.value)} />
        </div>

        <div className="w-28">
          <Input
            type="number"
            placeholder="Min amount"
            value={searchParams.get("amountMin") ?? ""}
            onChange={(e) => setParam("amountMin", e.target.value)}
          />
        </div>
        <div className="w-28">
          <Input
            type="number"
            placeholder="Max amount"
            value={searchParams.get("amountMax") ?? ""}
            onChange={(e) => setParam("amountMax", e.target.value)}
          />
        </div>

        <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={searchParams.get("isRecurring") === "true"}
            onChange={(e) => setParam("isRecurring", e.target.checked ? "true" : "")}
          />
          Recurring
        </label>
        <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={searchParams.get("isTransfer") === "true"}
            onChange={(e) => setParam("isTransfer", e.target.checked ? "true" : "")}
          />
          Transfers
        </label>
        <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={searchParams.get("reconciliationStatus") === "UNRECONCILED"}
            onChange={(e) => setParam("reconciliationStatus", e.target.checked ? "UNRECONCILED" : "")}
          />
          Unreconciled
        </label>

        <a href={`/api/export/transactions?${searchParams.toString()}&format=csv`} className="ml-auto">
          <Button variant="secondary" size="sm"><Download size={13} /> CSV</Button>
        </a>
        <a href={`/api/export/transactions?${searchParams.toString()}&format=xlsx`}>
          <Button variant="secondary" size="sm"><Download size={13} /> Excel</Button>
        </a>
      </div>

      {active.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {active.map(([k, v]) => (
            <button
              key={k}
              onClick={() => setParam(k, "")}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
            >
              {k}: {v} <X size={11} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
