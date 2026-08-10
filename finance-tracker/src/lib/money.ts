/**
 * Money is always stored/passed around as an integer number of minor units
 * (cents) to avoid floating point drift. These helpers are the only place
 * that should convert between minor units and display/decimal values.
 */

export const CURRENCIES = [
  "EUR",
  "USD",
  "GBP",
  "CHF",
  "CNY",
  "RSD",
  "JPY",
  "CAD",
  "AUD",
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number] | (string & {});

// Minor-unit decimal places per currency. Defaults to 2 for anything unlisted.
const ZERO_DECIMAL: Record<string, number> = {
  JPY: 0,
};

export function minorUnitDecimals(currency: string): number {
  return ZERO_DECIMAL[currency.toUpperCase()] ?? 2;
}

/** Convert a decimal amount (e.g. 12.34) into integer minor units (1234). */
export function toMinorUnits(amount: number, currency: string): number {
  const decimals = minorUnitDecimals(currency);
  return Math.round(amount * 10 ** decimals);
}

/** Convert integer minor units (1234) into a decimal amount (12.34). */
export function fromMinorUnits(minor: number, currency: string): number {
  const decimals = minorUnitDecimals(currency);
  return minor / 10 ** decimals;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  EUR: "€",
  USD: "$",
  GBP: "£",
  CHF: "CHF",
  CNY: "¥",
  RSD: "RSD",
  JPY: "¥",
  CAD: "CA$",
  AUD: "A$",
};

export function currencySymbol(currency: string): string {
  return CURRENCY_SYMBOLS[currency.toUpperCase()] ?? currency.toUpperCase();
}

export function formatMoney(
  minor: number,
  currency: string,
  opts: { showSign?: boolean; compact?: boolean } = {},
): string {
  const decimals = minorUnitDecimals(currency);
  const value = fromMinorUnits(minor, currency);
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    notation: opts.compact ? "compact" : "standard",
  }).format(Math.abs(value));

  const sign = value < 0 ? "-" : opts.showSign && value > 0 ? "+" : "";
  const symbol = currencySymbol(currency);
  const symbolIsPrefix = symbol.length <= 2 && /[^A-Za-z]/.test(symbol);

  return symbolIsPrefix
    ? `${sign}${symbol}${formatted}`
    : `${sign}${formatted} ${symbol}`;
}

export function sumMinor(values: number[]): number {
  return values.reduce((acc, v) => acc + v, 0);
}
