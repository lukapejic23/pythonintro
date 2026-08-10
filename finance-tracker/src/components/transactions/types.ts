export interface TransactionRowDto {
  id: string;
  date: string; // ISO
  merchant: string | null;
  normalizedDescription: string | null;
  originalDescription: string;
  notes: string | null;
  amount: number;
  currency: string;
  baseAmount: number | null;
  baseCurrency: string | null;
  transactionType: string;
  reconciliationStatus: string;
  transferId: string | null;
  recurringSeriesId: string | null;
  account: { id: string; name: string; color: string | null };
  category: { id: string; name: string; parentName: string | null } | null;
  tags: string[];
}
