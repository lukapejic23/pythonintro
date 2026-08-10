import { db } from "@/lib/db";
import { BudgetPeriod } from "@/generated/prisma/enums";
import { convertMinorAmount } from "@/lib/currency";
import { TransactionType } from "@/generated/prisma/enums";

const NON_TRANSFER: TransactionType[] = [
  TransactionType.EXPENSE,
  TransactionType.INCOME,
  TransactionType.REFUND,
  TransactionType.FEE,
  TransactionType.INTEREST,
  TransactionType.CASH_WITHDRAWAL,
];

export function currentPeriodRange(period: BudgetPeriod, startDate: Date, endDate: Date | null, asOf = new Date()) {
  if (period === BudgetPeriod.CUSTOM) {
    return { start: startDate, end: endDate ?? asOf };
  }
  if (period === BudgetPeriod.WEEKLY) {
    const day = asOf.getUTCDay();
    const start = new Date(asOf);
    start.setUTCDate(asOf.getUTCDate() - day);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setUTCDate(start.getUTCDate() + 6);
    end.setUTCHours(23, 59, 59, 999);
    return { start, end };
  }
  if (period === BudgetPeriod.ANNUAL) {
    return {
      start: new Date(Date.UTC(asOf.getUTCFullYear(), 0, 1)),
      end: new Date(Date.UTC(asOf.getUTCFullYear(), 11, 31, 23, 59, 59)),
    };
  }
  // MONTHLY
  return {
    start: new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), 1)),
    end: new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth() + 1, 0, 23, 59, 59)),
  };
}

export interface BudgetStatus {
  id: string;
  categoryId: string | null;
  name: string;
  budget: number; // minor units, budget currency
  currency: string;
  spent: number; // minor units, converted to budget currency
  remaining: number;
  percentUsed: number;
  isExceeded: boolean;
  periodStart: Date;
  periodEnd: Date;
  daysElapsed: number;
  daysTotal: number;
  daysRemaining: number;
  avgDailySpend: number;
  projectedSpend: number;
  projectedDifference: number; // projected - budget (positive = will exceed)
}

export async function getBudgetStatuses(asOf = new Date()): Promise<BudgetStatus[]> {
  const budgets = await db.budget.findMany({ include: { category: true }, orderBy: { createdAt: "asc" } });
  const statuses: BudgetStatus[] = [];

  for (const b of budgets) {
    const { start, end } = currentPeriodRange(b.period, b.startDate, b.endDate, asOf);

    // A budget on a parent category (e.g. "Transportation") should also
    // count spending in its subcategories (e.g. "Taxi", "Fuel") — the
    // same category tree is 2 levels deep everywhere else in the app.
    let categoryIds: string[] | null = null;
    if (b.categoryId) {
      const children = await db.category.findMany({ where: { parentId: b.categoryId }, select: { id: true } });
      categoryIds = [b.categoryId, ...children.map((c) => c.id)];
    }

    const where = categoryIds
      ? { categoryId: { in: categoryIds }, date: { gte: start, lte: end }, transactionType: { in: NON_TRANSFER } }
      : { categoryId: null, date: { gte: start, lte: end }, transactionType: { in: NON_TRANSFER } };

    const transactions = await db.transaction.findMany({
      where,
      select: { amount: true, currency: true, date: true },
    });

    let spent = 0;
    for (const t of transactions) {
      if (t.amount >= 0) continue;
      const { convertedMinor } = await convertMinorAmount(-t.amount, t.currency, b.currency, t.date);
      spent += convertedMinor;
    }

    const effectiveNow = asOf < end ? asOf : end;
    const daysTotal = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
    const daysElapsed = Math.max(1, Math.min(daysTotal, Math.round((effectiveNow.getTime() - start.getTime()) / 86400000) + 1));
    const daysRemaining = Math.max(0, daysTotal - daysElapsed);
    const avgDailySpend = spent / daysElapsed;
    const projectedSpend = Math.round(avgDailySpend * daysTotal);

    statuses.push({
      id: b.id,
      categoryId: b.categoryId,
      name: b.category?.name ?? b.name ?? "Overall budget",
      budget: b.amount,
      currency: b.currency,
      spent,
      remaining: b.amount - spent,
      percentUsed: b.amount > 0 ? spent / b.amount : 0,
      isExceeded: spent > b.amount,
      periodStart: start,
      periodEnd: end,
      daysElapsed,
      daysTotal,
      daysRemaining,
      avgDailySpend,
      projectedSpend,
      projectedDifference: projectedSpend - b.amount,
    });
  }

  return statuses;
}
