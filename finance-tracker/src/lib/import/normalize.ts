import { parse as parseDateFns, isValid } from "date-fns";
import type { DecimalFormat } from "./types";

const DATE_FORMATS = [
  "yyyy-MM-dd",
  "yyyy/MM/dd",
  "dd/MM/yyyy",
  "MM/dd/yyyy",
  "dd-MM-yyyy",
  "MM-dd-yyyy",
  "dd.MM.yyyy",
  "d/M/yyyy",
  "d.M.yyyy",
  "dd MMM yyyy",
  "MMM dd, yyyy",
  "MMM d yyyy",
  "d MMMM yyyy",
  "yyyyMMdd",
];

/** Parse a date string, optionally preferring a known format first. */
export function parseFlexibleDate(raw: string, preferredFormat?: string): Date | null {
  const value = raw.trim();
  if (!value) return null;

  const candidates = preferredFormat
    ? [preferredFormat, ...DATE_FORMATS.filter((f) => f !== preferredFormat)]
    : DATE_FORMATS;

  for (const fmt of candidates) {
    const d = parseDateFns(value, fmt, new Date());
    if (isValid(d) && d.getFullYear() > 1970 && d.getFullYear() < 2100) return d;
  }

  // Native fallback (handles ISO 8601 with time, RFC formats, etc.)
  const native = new Date(value);
  if (isValid(native) && !Number.isNaN(native.getTime())) return native;

  return null;
}

/**
 * Parse a monetary string into a decimal number (not minor units), given
 * whether the source uses European (1.234,56) or US (1,234.56) grouping.
 * Handles currency symbols, whitespace, parentheses-as-negative, and
 * leading/trailing sign.
 */
export function parseFlexibleAmount(raw: string, format: DecimalFormat): number | null {
  let value = raw.trim();
  if (!value) return null;

  let negative = false;
  if (/^\(.*\)$/.test(value)) {
    negative = true;
    value = value.slice(1, -1);
  }

  // Strip everything except digits, separators, and sign characters.
  value = value.replace(/[^0-9.,+\-]/g, "");
  if (!value) return null;

  if (value.startsWith("-")) {
    negative = true;
    value = value.slice(1);
  } else if (value.startsWith("+")) {
    value = value.slice(1);
  }
  if (value.endsWith("-")) {
    negative = true;
    value = value.slice(0, -1);
  }

  if (format === "EU") {
    value = value.replace(/\./g, "").replace(",", ".");
  } else {
    value = value.replace(/,/g, "");
  }

  const num = Number.parseFloat(value);
  if (Number.isNaN(num)) return null;
  return negative ? -num : num;
}

/** Best-effort guess at whether a set of amount-like strings is EU or US formatted. */
export function detectDecimalFormat(samples: string[]): DecimalFormat {
  let euScore = 0;
  let usScore = 0;
  for (const s of samples) {
    const trimmed = s.trim();
    if (/,\d{2}$/.test(trimmed) && trimmed.includes(".")) euScore += 2;
    else if (/,\d{2}$/.test(trimmed)) euScore += 1;
    if (/\.\d{2}$/.test(trimmed) && trimmed.includes(",")) usScore += 2;
    else if (/\.\d{2}$/.test(trimmed)) usScore += 1;
    if (/,\d{3}/.test(trimmed)) usScore += 1;
    if (/\.\d{3}/.test(trimmed) && /,\d{1,2}$/.test(trimmed)) euScore += 1;
  }
  return euScore >= usScore ? "EU" : "US";
}

const CURRENCY_SYMBOL_MAP: Record<string, string> = {
  "€": "EUR",
  "$": "USD",
  "£": "GBP",
  "¥": "CNY",
  "Fr": "CHF",
  "CHF": "CHF",
  "RSD": "RSD",
  "din": "RSD",
};

export function detectCurrencyFromText(text: string): string | null {
  const isoMatch = text.match(/\b(EUR|USD|GBP|CHF|CNY|RSD|JPY|CAD|AUD)\b/i);
  if (isoMatch) return isoMatch[1].toUpperCase();
  for (const [symbol, code] of Object.entries(CURRENCY_SYMBOL_MAP)) {
    if (text.includes(symbol)) return code;
  }
  return null;
}
