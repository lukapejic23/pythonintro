import { db } from "@/lib/db";
import { RateSource } from "@/generated/prisma/enums";

/**
 * Exchange rate architecture
 * --------------------------
 * The `ExchangeRate` table is the single source of truth for currency
 * conversion. Rows are keyed by (date, fromCurrency, toCurrency) so a
 * manual override simply upserts the same key and takes precedence going
 * forward — there's nothing else to reconcile.
 *
 * No live FX API is wired up (this app avoids unnecessary external calls
 * for a personal-finance tool), so we seed a deterministic daily rate
 * table against EUR for the supported currencies. The lookup function
 * below is written so a real API can be dropped in later purely by
 * changing how rows get into this table — everything that *reads* rates
 * already tolerates gaps, uses nearest-date fallback, and triangulates
 * through EUR when a direct pair isn't stored.
 */

// Approximate real-world value of 1 unit of currency in EUR, used only to
// seed a plausible-looking local rate table.
const APPROX_RATE_TO_EUR: Record<string, number> = {
  EUR: 1,
  USD: 0.92,
  GBP: 1.17,
  CHF: 1.04,
  CNY: 0.128,
  RSD: 0.00853,
  JPY: 0.0061,
  CAD: 0.68,
  AUD: 0.61,
};

export function listSeedCurrencies(): string[] {
  return Object.keys(APPROX_RATE_TO_EUR);
}

/** Deterministic small daily wobble so historical rates aren't flat-lined. */
function wobble(seedKey: string, dayIndex: number): number {
  let hash = 0;
  for (let i = 0; i < seedKey.length; i++) {
    hash = (hash * 31 + seedKey.charCodeAt(i)) >>> 0;
  }
  const phase = (hash % 1000) / 1000;
  return 1 + 0.015 * Math.sin(dayIndex / 17 + phase * Math.PI * 2);
}

export async function seedExchangeRatesIfNeeded(daysBack = 730): Promise<void> {
  const existing = await db.exchangeRate.count({ where: { source: RateSource.SEED } });
  if (existing > 0) return;

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const rows: {
    date: Date;
    fromCurrency: string;
    toCurrency: string;
    rate: number;
    source: RateSource;
  }[] = [];

  const currencies = Object.keys(APPROX_RATE_TO_EUR).filter((c) => c !== "EUR");

  for (let d = 0; d <= daysBack; d++) {
    const date = new Date(today);
    date.setUTCDate(date.getUTCDate() - d);
    for (const currency of currencies) {
      const base = APPROX_RATE_TO_EUR[currency];
      const rate = base * wobble(currency, d);
      rows.push({
        date,
        fromCurrency: currency,
        toCurrency: "EUR",
        rate,
        source: RateSource.SEED,
      });
      rows.push({
        date,
        fromCurrency: "EUR",
        toCurrency: currency,
        rate: 1 / rate,
        source: RateSource.SEED,
      });
    }
  }

  // SQLite has a bound-parameter limit; chunk the insert.
  const chunkSize = 500;
  for (let i = 0; i < rows.length; i += chunkSize) {
    await db.exchangeRate.createMany({ data: rows.slice(i, i + chunkSize) });
  }
}

async function nearestRate(
  fromCurrency: string,
  toCurrency: string,
  date: Date,
): Promise<number | null> {
  const [earlierOrSame, later] = await Promise.all([
    db.exchangeRate.findFirst({
      where: { fromCurrency, toCurrency, date: { lte: date } },
      orderBy: { date: "desc" },
    }),
    db.exchangeRate.findFirst({
      where: { fromCurrency, toCurrency, date: { gt: date } },
      orderBy: { date: "asc" },
    }),
  ]);

  if (earlierOrSame && later) {
    const dEarlier = date.getTime() - earlierOrSame.date.getTime();
    const dLater = later.date.getTime() - date.getTime();
    return dEarlier <= dLater ? earlierOrSame.rate : later.rate;
  }
  return (earlierOrSame ?? later)?.rate ?? null;
}

/**
 * Resolve a conversion rate from `fromCurrency` to `toCurrency` as of
 * `date`. Tries, in order: identity, direct pair, inverse pair, and a
 * two-hop bridge through EUR. Falls back to 1 only as an absolute last
 * resort (e.g. an unsupported currency with no data at all).
 */
export async function getExchangeRate(
  fromCurrency: string,
  toCurrency: string,
  date: Date,
): Promise<number> {
  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();
  if (from === to) return 1;

  const direct = await nearestRate(from, to, date);
  if (direct != null) return direct;

  const inverse = await nearestRate(to, from, date);
  if (inverse != null && inverse !== 0) return 1 / inverse;

  if (from !== "EUR" && to !== "EUR") {
    const [fromToEur, eurToTarget] = await Promise.all([
      getExchangeRate(from, "EUR", date),
      getExchangeRate("EUR", to, date),
    ]);
    if (fromToEur && eurToTarget) return fromToEur * eurToTarget;
  }

  return 1;
}

export async function convertMinorAmount(
  amountMinor: number,
  fromCurrency: string,
  toCurrency: string,
  date: Date,
): Promise<{ rate: number; convertedMinor: number }> {
  const rate = await getExchangeRate(fromCurrency, toCurrency, date);
  // Both currencies default to 2 decimal places in this app's supported
  // set, so a straight multiply keeps things in minor units.
  const convertedMinor = Math.round(amountMinor * rate);
  return { rate, convertedMinor };
}

export async function setManualExchangeRate(
  fromCurrency: string,
  toCurrency: string,
  date: Date,
  rate: number,
): Promise<void> {
  const day = new Date(date);
  day.setUTCHours(0, 0, 0, 0);
  await db.exchangeRate.upsert({
    where: {
      date_fromCurrency_toCurrency: {
        date: day,
        fromCurrency: fromCurrency.toUpperCase(),
        toCurrency: toCurrency.toUpperCase(),
      },
    },
    create: {
      date: day,
      fromCurrency: fromCurrency.toUpperCase(),
      toCurrency: toCurrency.toUpperCase(),
      rate,
      source: RateSource.MANUAL,
    },
    update: { rate, source: RateSource.MANUAL },
  });
}

/**
 * Recompute the cached baseAmount/baseCurrency/exchangeRate fields on
 * every transaction. Call this after the base currency changes, or after
 * exchange rates are edited, so cached values don't go stale. The cache
 * exists purely for fast reads (dashboard aggregation); it is never the
 * source of truth.
 */
export async function recomputeAllConversions(baseCurrency: string): Promise<number> {
  const base = baseCurrency.toUpperCase();
  const transactions = await db.transaction.findMany({
    select: { id: true, amount: true, currency: true, date: true },
  });

  let updated = 0;
  const batchSize = 100;
  for (let i = 0; i < transactions.length; i += batchSize) {
    const batch = transactions.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (t) => {
        const { rate, convertedMinor } = await convertMinorAmount(
          t.amount,
          t.currency,
          base,
          t.date,
        );
        await db.transaction.update({
          where: { id: t.id },
          data: { baseAmount: convertedMinor, baseCurrency: base, exchangeRate: rate },
        });
      }),
    );
    updated += batch.length;
  }
  return updated;
}
