export interface ParsedFile {
  headers: string[];
  rows: string[][];
  sheetNames?: string[];
  activeSheet?: string;
}

export type ColumnRole =
  | "date"
  | "valueDate"
  | "description"
  | "merchant"
  | "debit"
  | "credit"
  | "amount"
  | "currency"
  | "balance"
  | "referenceId"
  | "category"
  | "ignore";

export const COLUMN_ROLE_LABELS: Record<ColumnRole, string> = {
  date: "Date",
  valueDate: "Value date",
  description: "Description",
  merchant: "Merchant / payee",
  debit: "Debit (expense)",
  credit: "Credit (income)",
  amount: "Amount",
  currency: "Currency",
  balance: "Balance",
  referenceId: "Reference / ID",
  category: "Category",
  ignore: "Ignore",
};

export type DecimalFormat = "EU" | "US";

export interface ColumnMapping {
  // column index -> role. A role may be assigned to at most one column,
  // except that debit+credit may both be present together.
  columns: Record<number, ColumnRole>;
  dateFormat?: string;
  decimalFormat: DecimalFormat;
  invertSign?: boolean;
}

export interface ColumnDetectionResult {
  mapping: ColumnMapping;
  confidence: Record<number, number>; // column index -> 0..1
}

export interface RowError {
  row: number; // 1-indexed, relative to data rows (excludes header)
  reason: string;
  raw: string[];
}

export interface CandidateTransaction {
  row: number;
  date: Date;
  valueDate: Date | null;
  originalDescription: string;
  normalizedDescription: string;
  merchant: string;
  amount: number; // minor units, signed
  currency: string;
  externalId: string | null;
  balanceHint: number | null; // minor units, if a balance column was present
  categoryName: string | null; // from a mapped category column, if the source file already categorizes rows
}

export interface AnalyzeResult {
  parsed: ParsedFile;
  preview: string[][]; // first ~20 rows
  detection: ColumnDetectionResult;
  matchedProfileId: string | null;
  matchedProfileName: string | null;
  headerSignature: string;
}
