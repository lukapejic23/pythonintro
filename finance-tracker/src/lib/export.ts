import * as XLSX from "xlsx";
import Papa from "papaparse";
import { fromMinorUnits } from "@/lib/money";

export interface ExportableTransaction {
  date: Date;
  valueDate: Date | null;
  merchant: string | null;
  originalDescription: string;
  category: string | null;
  subcategory: string | null;
  account: string;
  amount: number;
  currency: string;
  baseAmount: number | null;
  baseCurrency: string | null;
  transactionType: string;
  notes: string | null;
  tags: string[];
  reconciliationStatus: string;
}

function toRows(transactions: ExportableTransaction[]) {
  return transactions.map((t) => ({
    Date: t.date.toISOString().slice(0, 10),
    "Value Date": t.valueDate ? t.valueDate.toISOString().slice(0, 10) : "",
    Merchant: t.merchant ?? "",
    Description: t.originalDescription,
    Category: t.category ?? "",
    Subcategory: t.subcategory ?? "",
    Account: t.account,
    Amount: fromMinorUnits(t.amount, t.currency),
    Currency: t.currency,
    "Base Amount": t.baseAmount != null ? fromMinorUnits(t.baseAmount, t.baseCurrency ?? t.currency) : "",
    "Base Currency": t.baseCurrency ?? "",
    Type: t.transactionType,
    Notes: t.notes ?? "",
    Tags: t.tags.join(", "),
    Reconciliation: t.reconciliationStatus,
  }));
}

export function transactionsToCsv(transactions: ExportableTransaction[]): string {
  return Papa.unparse(toRows(transactions));
}

export function transactionsToXlsx(transactions: ExportableTransaction[]): Buffer {
  const rows = toRows(transactions);
  const sheet = XLSX.utils.json_to_sheet(rows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Transactions");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

export function rowsToCsv(rows: Record<string, unknown>[]): string {
  return Papa.unparse(rows);
}

export function rowsToXlsx(rows: Record<string, unknown>[], sheetName = "Sheet1"): Buffer {
  const sheet = XLSX.utils.json_to_sheet(rows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName);
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
