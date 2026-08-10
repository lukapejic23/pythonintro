import { NextRequest } from "next/server";
import { listTransactions, type TransactionFilters } from "@/actions/transactions";
import { transactionsToCsv, transactionsToXlsx, type ExportableTransaction } from "@/lib/export";
import type { TransactionType, ReconciliationStatus } from "@/generated/prisma/enums";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const get = (key: string) => sp.get(key) ?? undefined;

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

  const { items } = await listTransactions(filters, 1, 100000);

  const rows: ExportableTransaction[] = items.map((t) => ({
    date: t.date,
    valueDate: t.valueDate,
    merchant: t.merchant,
    originalDescription: t.originalDescription,
    category: t.category?.parent?.name ?? t.category?.name ?? null,
    subcategory: t.category?.parent ? t.category.name : null,
    account: t.account.name,
    amount: t.amount,
    currency: t.currency,
    baseAmount: t.baseAmount,
    baseCurrency: t.baseCurrency,
    transactionType: t.transactionType,
    notes: t.notes,
    tags: t.tags.map((tag) => tag.name),
    reconciliationStatus: t.reconciliationStatus,
  }));

  const format = sp.get("format") === "xlsx" ? "xlsx" : "csv";
  const filename = `transactions-${new Date().toISOString().slice(0, 10)}.${format}`;

  if (format === "xlsx") {
    const buffer = transactionsToXlsx(rows);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  }

  const csv = transactionsToCsv(rows);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
