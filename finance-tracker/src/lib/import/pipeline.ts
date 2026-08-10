import type { CandidateTransaction, ColumnMapping, ParsedFile, RowError } from "./types";
import { parseFlexibleAmount, parseFlexibleDate, detectCurrencyFromText } from "./normalize";
import { normalizeDescription, normalizeMerchant } from "@/lib/merchant";
import { toMinorUnits } from "@/lib/money";

function colOf(mapping: ColumnMapping, role: string): number | null {
  const entry = Object.entries(mapping.columns).find(([, r]) => r === role);
  return entry ? Number(entry[0]) : null;
}

export interface BuildResult {
  candidates: CandidateTransaction[];
  errors: RowError[];
}

export function buildCandidateTransactions(
  parsed: ParsedFile,
  mapping: ColumnMapping,
  accountCurrency: string,
): BuildResult {
  const dateCol = colOf(mapping, "date");
  const valueDateCol = colOf(mapping, "valueDate");
  const descCol = colOf(mapping, "description");
  const merchantCol = colOf(mapping, "merchant");
  const debitCol = colOf(mapping, "debit");
  const creditCol = colOf(mapping, "credit");
  const amountCol = colOf(mapping, "amount");
  const currencyCol = colOf(mapping, "currency");
  const balanceCol = colOf(mapping, "balance");
  const refCol = colOf(mapping, "referenceId");
  const categoryCol = colOf(mapping, "category");

  const candidates: CandidateTransaction[] = [];
  const errors: RowError[] = [];

  if (dateCol === null) {
    errors.push({ row: 0, reason: "No column is mapped to Date — mapping is incomplete.", raw: [] });
  }
  if (amountCol === null && debitCol === null && creditCol === null) {
    errors.push({ row: 0, reason: "No column is mapped to Amount / Debit / Credit — mapping is incomplete.", raw: [] });
  }
  if (dateCol === null || (amountCol === null && debitCol === null && creditCol === null)) {
    return { candidates, errors };
  }

  parsed.rows.forEach((row, idx) => {
    const rowNum = idx + 1;

    const date = parseFlexibleDate(row[dateCol] ?? "", mapping.dateFormat);
    if (!date) {
      errors.push({ row: rowNum, reason: `Invalid date format: "${row[dateCol] ?? ""}"`, raw: row });
      return;
    }
    const valueDate = valueDateCol !== null ? parseFlexibleDate(row[valueDateCol] ?? "", mapping.dateFormat) : null;

    let amount: number | null = null;
    if (debitCol !== null || creditCol !== null) {
      const debitRaw = debitCol !== null ? row[debitCol] ?? "" : "";
      const creditRaw = creditCol !== null ? row[creditCol] ?? "" : "";
      const debitVal = debitRaw.trim() ? parseFlexibleAmount(debitRaw, mapping.decimalFormat) : 0;
      const creditVal = creditRaw.trim() ? parseFlexibleAmount(creditRaw, mapping.decimalFormat) : 0;
      if (debitVal === null || creditVal === null) {
        errors.push({ row: rowNum, reason: `Invalid amount in debit/credit column ("${debitRaw}" / "${creditRaw}")`, raw: row });
        return;
      }
      amount = creditVal - Math.abs(debitVal);
    } else if (amountCol !== null) {
      const raw = row[amountCol] ?? "";
      const parsed2 = parseFlexibleAmount(raw, mapping.decimalFormat);
      if (parsed2 === null) {
        errors.push({ row: rowNum, reason: `Invalid amount format: "${raw}"`, raw: row });
        return;
      }
      amount = parsed2;
    }

    if (amount === null) {
      errors.push({ row: rowNum, reason: "Missing amount", raw: row });
      return;
    }
    if (mapping.invertSign) amount = -amount;

    const descRaw = descCol !== null ? row[descCol] ?? "" : "";
    const merchantRaw = merchantCol !== null ? row[merchantCol] ?? "" : "";
    const originalDescription = [descRaw, merchantCol !== null && merchantCol !== descCol ? merchantRaw : ""]
      .filter(Boolean)
      .join(" — ") || row.filter((c, i) => ![dateCol, valueDateCol, amountCol, debitCol, creditCol, balanceCol, categoryCol].includes(i)).join(" ").trim();

    if (!originalDescription) {
      errors.push({ row: rowNum, reason: "Missing description", raw: row });
      return;
    }

    let currency = accountCurrency;
    if (currencyCol !== null) {
      const raw = (row[currencyCol] ?? "").trim().toUpperCase();
      if (raw) currency = /^[A-Z]{3}$/.test(raw) ? raw : detectCurrencyFromText(raw) ?? accountCurrency;
    } else {
      currency = detectCurrencyFromText(descRaw) ?? accountCurrency;
    }

    const balanceRaw = balanceCol !== null ? row[balanceCol] ?? "" : "";
    const balanceHint = balanceRaw.trim() ? parseFlexibleAmount(balanceRaw, mapping.decimalFormat) : null;

    candidates.push({
      row: rowNum,
      date,
      valueDate,
      originalDescription,
      normalizedDescription: normalizeDescription(originalDescription),
      merchant: merchantRaw ? normalizeMerchant(merchantRaw) : normalizeMerchant(descRaw || originalDescription),
      amount: toMinorUnits(amount, currency),
      currency,
      externalId: refCol !== null && row[refCol]?.trim() ? row[refCol].trim() : null,
      balanceHint: balanceHint !== null ? toMinorUnits(balanceHint, currency) : null,
      categoryName: categoryCol !== null && row[categoryCol]?.trim() ? row[categoryCol].trim() : null,
    });
  });

  return { candidates, errors };
}
