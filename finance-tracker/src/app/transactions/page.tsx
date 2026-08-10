import Link from "next/link";
import { listTransactions, type TransactionFilters } from "@/actions/transactions";
import { listAccounts } from "@/actions/accounts";
import { listCategoriesFlat } from "@/actions/categories";
import { listTags } from "@/actions/transactions";
import { FilterBar } from "@/components/transactions/filter-bar";
import { CURRENCIES } from "@/lib/money";
import { TransactionsTable } from "@/components/transactions/transactions-table";
import { Button } from "@/components/ui/primitives";
import type { TransactionRowDto } from "@/components/transactions/types";
import type { TransactionType, ReconciliationStatus } from "@/generated/prisma/enums";

const PAGE_SIZE = 40;

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const get = (key: string) => (typeof sp[key] === "string" ? (sp[key] as string) : undefined);

  const filters: TransactionFilters = {
    search: get("search"),
    accountId: get("accountId"),
    categoryId: get("categoryId"),
    dateFrom: get("dateFrom"),
    dateTo: get("dateTo"),
    currency: get("currency"),
    tagId: get("tagId"),
    amountMin: get("amountMin") ? Math.round(Number(get("amountMin")) * 100) : undefined,
    amountMax: get("amountMax") ? Math.round(Number(get("amountMax")) * 100) : undefined,
    transactionType: get("transactionType") as TransactionType | undefined,
    isTransfer: get("isTransfer") === "true" ? true : undefined,
    isRecurring: get("isRecurring") === "true" ? true : undefined,
    reconciliationStatus: get("reconciliationStatus") as ReconciliationStatus | undefined,
  };
  const page = Number(get("page") ?? "1") || 1;

  const [{ items, total }, accounts, categories, tags] = await Promise.all([
    listTransactions(filters, page, PAGE_SIZE),
    listAccounts(),
    listCategoriesFlat(),
    listTags(),
  ]);

  const rows: TransactionRowDto[] = items.map((t) => ({
    id: t.id,
    date: t.date.toISOString(),
    merchant: t.merchant,
    normalizedDescription: t.normalizedDescription,
    originalDescription: t.originalDescription,
    notes: t.notes,
    amount: t.amount,
    currency: t.currency,
    baseAmount: t.baseAmount,
    baseCurrency: t.baseCurrency,
    transactionType: t.transactionType,
    reconciliationStatus: t.reconciliationStatus,
    transferId: t.transferId,
    recurringSeriesId: t.recurringSeriesId,
    account: { id: t.account.id, name: t.account.name, color: t.account.color },
    category: t.category ? { id: t.category.id, name: t.category.name, parentName: t.category.parent?.name ?? null } : null,
    tags: t.tags.map((tag) => tag.name),
  }));

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const paramsWithoutPage = new URLSearchParams(
    Object.entries(sp).filter(([k]) => k !== "page").map(([k, v]) => [k, String(v ?? "")]),
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Transactions</h1>
          <p className="text-sm text-[var(--text-muted)]">{total} transaction{total === 1 ? "" : "s"}</p>
        </div>
      </div>

      <FilterBar
        accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        tags={tags.map((t) => ({ id: t.id, name: t.name }))}
        currencies={[...CURRENCIES]}
      />

      <TransactionsTable transactions={rows} categories={categories.map((c) => ({ id: c.id, name: c.name }))} />

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          {page <= 1 ? (
            <Button variant="secondary" size="sm" disabled>Previous</Button>
          ) : (
            <Link href={`/transactions?${paramsWithoutPage.toString()}&page=${page - 1}`}>
              <Button variant="secondary" size="sm">Previous</Button>
            </Link>
          )}
          <span className="text-xs text-[var(--text-muted)]">Page {page} of {totalPages}</span>
          {page >= totalPages ? (
            <Button variant="secondary" size="sm" disabled>Next</Button>
          ) : (
            <Link href={`/transactions?${paramsWithoutPage.toString()}&page=${page + 1}`}>
              <Button variant="secondary" size="sm">Next</Button>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
