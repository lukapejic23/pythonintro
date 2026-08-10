import { db } from "@/lib/db";
import { RecurringFrequency, TransactionType } from "@/generated/prisma/enums";

interface Gap {
  days: number;
}

function classifyFrequency(avgDays: number): RecurringFrequency | null {
  if (avgDays >= 5 && avgDays <= 9) return RecurringFrequency.WEEKLY;
  if (avgDays >= 12 && avgDays <= 17) return RecurringFrequency.BIWEEKLY;
  if (avgDays >= 25 && avgDays <= 35) return RecurringFrequency.MONTHLY;
  if (avgDays >= 80 && avgDays <= 100) return RecurringFrequency.QUARTERLY;
  if (avgDays >= 350 && avgDays <= 380) return RecurringFrequency.ANNUAL;
  return null;
}

function stddev(values: number[]): number {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function nextDate(from: Date, freq: RecurringFrequency): Date {
  const d = new Date(from);
  switch (freq) {
    case RecurringFrequency.WEEKLY: d.setUTCDate(d.getUTCDate() + 7); break;
    case RecurringFrequency.BIWEEKLY: d.setUTCDate(d.getUTCDate() + 14); break;
    case RecurringFrequency.MONTHLY: d.setUTCMonth(d.getUTCMonth() + 1); break;
    case RecurringFrequency.QUARTERLY: d.setUTCMonth(d.getUTCMonth() + 3); break;
    case RecurringFrequency.ANNUAL: d.setUTCFullYear(d.getUTCFullYear() + 1); break;
    default: break;
  }
  return d;
}

/**
 * Detect recurring payments (subscriptions, rent, salary, ...) by
 * clustering non-transfer transactions on (merchant, account, direction)
 * and checking whether the gaps between occurrences are consistent enough
 * to imply a cadence. Existing manually-flagged series are left alone.
 */
export async function detectRecurringSeries(): Promise<number> {
  const transactions = await db.transaction.findMany({
    where: { transactionType: { notIn: [TransactionType.TRANSFER] }, merchant: { not: null } },
    select: {
      id: true, merchant: true, accountId: true, amount: true, currency: true,
      date: true, categoryId: true, recurringSeriesId: true,
    },
    orderBy: { date: "asc" },
  });

  const groups = new Map<string, typeof transactions>();
  for (const t of transactions) {
    const direction = t.amount < 0 ? "out" : "in";
    const key = `${t.merchant}|${t.accountId}|${direction}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(t);
  }

  let seriesCount = 0;

  for (const [key, group] of groups) {
    if (group.length < 2) continue;

    const gaps: Gap[] = [];
    for (let i = 1; i < group.length; i++) {
      const days = (group[i].date.getTime() - group[i - 1].date.getTime()) / (1000 * 60 * 60 * 24);
      gaps.push({ days });
    }
    const dayValues = gaps.map((g) => g.days).filter((d) => d > 1);
    if (dayValues.length < 1) continue;

    const avg = dayValues.reduce((a, b) => a + b, 0) / dayValues.length;
    const sd = stddev(dayValues);
    const cv = avg > 0 ? sd / avg : 1;
    if (cv > 0.3) continue; // too irregular to call "recurring"

    const freq = classifyFrequency(avg);
    if (!freq) continue;

    const [merchant, accountId] = key.split("|");
    const last = group[group.length - 1];
    const amounts = group.map((t) => Math.abs(t.amount)).sort((a, b) => a - b);
    const median = amounts[Math.floor(amounts.length / 2)];

    const existing = await db.recurringSeries.findFirst({
      where: { merchant, accountId, isManual: false },
    });

    const data = {
      merchant,
      accountId,
      categoryId: last.categoryId,
      approxAmount: last.amount < 0 ? -median : median,
      currency: last.currency,
      frequency: freq,
      nextExpectedDate: nextDate(last.date, freq),
      active: true,
    };

    const series = existing
      ? await db.recurringSeries.update({ where: { id: existing.id }, data })
      : await db.recurringSeries.create({ data });

    await db.transaction.updateMany({
      where: { id: { in: group.map((t) => t.id) } },
      data: { recurringSeriesId: series.id },
    });

    seriesCount += 1;
  }

  return seriesCount;
}
