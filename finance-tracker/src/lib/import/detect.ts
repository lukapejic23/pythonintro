import type { ColumnDetectionResult, ColumnMapping, ColumnRole } from "./types";
import { detectDecimalFormat } from "./normalize";

// Keyword dictionary covering English + a few common European-bank
// languages (Italian, French, German) so real-world exports like
// Intesa Sanpaolo's "Data / Descrizione / Dare / Avere / Saldo" are
// recognized out of the box.
const KEYWORDS: Record<Exclude<ColumnRole, "ignore">, string[]> = {
  date: ["date", "data", "transaction date", "posting date", "booking date", "datum", "buchungstag", "operation date"],
  valueDate: ["value date", "data valuta", "valuta", "date valeur", "wertstellung"],
  description: [
    "description", "descrizione", "narrative", "details", "memo", "causale",
    "libellé", "libelle", "verwendungszweck", "particulars", "transaction details",
  ],
  merchant: ["merchant", "payee", "beneficiary", "beneficiario", "counterparty", "controparte"],
  debit: ["debit", "dare", "withdrawal", "addebito", "débit", "soll", "money out", "paid out"],
  credit: ["credit", "avere", "deposit", "accredito", "crédit", "haben", "money in", "paid in"],
  amount: ["amount", "importo", "transaction amount", "montant", "betrag", "value"],
  currency: ["currency", "valuta", "ccy", "devise", "währung", "iso currency"],
  balance: ["balance", "saldo", "running balance", "solde", "kontostand", "closing balance"],
  referenceId: ["reference", "transaction id", "ref", "riferimento", "référence", "id", "transazione"],
  category: ["category", "categoria", "catégorie", "kategorie", "tag", "type of expense"],
};

function scoreHeader(header: string, role: Exclude<ColumnRole, "ignore">): number {
  const h = header.trim().toLowerCase();
  let best = 0;
  for (const kw of KEYWORDS[role]) {
    if (h === kw) best = Math.max(best, 1);
    else if (h.includes(kw)) best = Math.max(best, 0.75);
  }
  return best;
}

function looksLikeDate(samples: string[]): number {
  const dateRe = /^\d{1,4}[/.\-]\d{1,2}[/.\-]\d{1,4}$|^\d{1,2}\s+\w{3,}\s+\d{2,4}$/;
  const hits = samples.filter((s) => dateRe.test(s.trim())).length;
  return samples.length ? hits / samples.length : 0;
}

function looksLikeNumber(samples: string[]): number {
  const numRe = /^[+\-(]?\s?[€$£¥]?\s?[\d.,]+\s?[€$£¥]?\)?$/;
  const nonEmpty = samples.filter((s) => s.trim() !== "");
  if (!nonEmpty.length) return 0;
  const hits = nonEmpty.filter((s) => numRe.test(s.trim())).length;
  return hits / nonEmpty.length;
}

function mostlyNegativeOrPositive(samples: string[]): "neg" | "pos" | "mixed" {
  const nums = samples
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (s.startsWith("-") || /^\(.*\)$/.test(s) ? -1 : 1));
  if (!nums.length) return "mixed";
  const neg = nums.filter((n) => n < 0).length;
  if (neg === nums.length) return "neg";
  if (neg === 0) return "pos";
  return "mixed";
}

/**
 * Heuristically map spreadsheet columns to transaction fields. Every
 * suggestion carries a confidence score so the UI can flag low-confidence
 * guesses for manual review rather than silently trusting them.
 */
export function detectColumns(headers: string[], sampleRows: string[][]): ColumnDetectionResult {
  const columns: Record<number, ColumnRole> = {};
  const confidence: Record<number, number> = {};

  const columnSamples: string[][] = headers.map((_, i) => sampleRows.map((r) => r[i] ?? ""));

  const roles: Exclude<ColumnRole, "ignore">[] = [
    "date", "valueDate", "description", "merchant", "debit", "credit",
    "amount", "currency", "balance", "referenceId", "category",
  ];

  // Score every (column, role) pair from header text; content shape acts
  // as a tie-breaker / secondary signal.
  const scores: number[][] = headers.map((h, colIdx) =>
    roles.map((role) => {
      let s = scoreHeader(h, role) * 2; // header match weighted highest
      const samples = columnSamples[colIdx];
      if ((role === "date" || role === "valueDate") && looksLikeDate(samples) > 0.6) s += 0.5;
      if ((role === "debit" || role === "credit" || role === "amount" || role === "balance") && looksLikeNumber(samples) > 0.6) {
        s += 0.4;
      }
      return s;
    }),
  );

  const assignedRoles = new Set<Exclude<ColumnRole, "ignore">>();
  const assignedCols = new Set<number>();

  // Greedy best-match assignment, highest score first.
  const flat: { col: number; roleIdx: number; score: number }[] = [];
  scores.forEach((rowScores, col) => rowScores.forEach((score, roleIdx) => flat.push({ col, roleIdx, score })));
  flat.sort((a, b) => b.score - a.score);

  for (const { col, roleIdx, score } of flat) {
    if (score <= 0) continue;
    const role = roles[roleIdx];
    if (assignedCols.has(col)) continue;
    // debit + credit may coexist; every other role is unique.
    if (assignedRoles.has(role) && role !== "debit" && role !== "credit") continue;
    if (role === "debit" && assignedRoles.has("debit")) continue;
    if (role === "credit" && assignedRoles.has("credit")) continue;
    // amount is mutually exclusive with debit/credit split
    if (role === "amount" && (assignedRoles.has("debit") || assignedRoles.has("credit"))) continue;
    if ((role === "debit" || role === "credit") && assignedRoles.has("amount")) continue;

    columns[col] = role;
    confidence[col] = Math.min(1, score / 2);
    assignedCols.add(col);
    assignedRoles.add(role);
  }

  headers.forEach((_, col) => {
    if (!(col in columns)) columns[col] = "ignore";
  });

  // Sanity check: if a "debit" column is actually all-positive and there's
  // no credit column, it's probably a plain signed amount column mislabeled.
  const debitCol = Object.entries(columns).find(([, r]) => r === "debit")?.[0];
  if (debitCol !== undefined && !Object.values(columns).includes("credit")) {
    const sign = mostlyNegativeOrPositive(columnSamples[Number(debitCol)]);
    if (sign === "mixed") {
      columns[Number(debitCol)] = "amount";
      confidence[Number(debitCol)] = Math.max(confidence[Number(debitCol)] ?? 0.4, 0.4);
    }
  }

  const amountCol = Object.entries(columns).find(([, r]) => r === "amount" || r === "debit")?.[0];
  const decimalFormat = amountCol !== undefined
    ? detectDecimalFormat(columnSamples[Number(amountCol)].filter(Boolean))
    : "EU";

  const mapping: ColumnMapping = {
    columns,
    decimalFormat,
    invertSign: false,
  };

  return { mapping, confidence };
}
