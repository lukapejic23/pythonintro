import { db } from "@/lib/db";
import { TransactionType } from "@/generated/prisma/enums";
import { convertMinorAmount } from "@/lib/currency";

// Transfers move money between the user's own accounts/cards and must
// never be counted as spending or income.
const NON_TRANSFER: TransactionType[] = [
  TransactionType.EXPENSE,
  TransactionType.INCOME,
  TransactionType.REFUND,
  TransactionType.FEE,
  TransactionType.INTEREST,
  TransactionType.CASH_WITHDRAWAL,
];

export interface CashFlow {
  income: number; // minor units, base currency
  expenses: number; // minor units, positive
  net: number;
}

async function baseAmountsInRange(start: Date, end: Date, baseCurrency: string) {
  const transactions = await db.transaction.findMany({
    where: { date: { gte: start, lte: end }, transactionType: { in: NON_TRANSFER } },
    select: {
      id: true, amount: true, currency: true, date: true, categoryId: true,
      category: {
        select: {
          id: true, name: true, parentId: true, color: true, icon: true,
          parent: { select: { id: true, name: true, color: true, icon: true } },
        },
      },
    },
  });

  const withBase = await Promise.all(
    transactions.map(async (t) => {
      const { convertedMinor } = await convertMinorAmount(t.amount, t.currency, baseCurrency, t.date);
      return { ...t, baseAmount: convertedMinor };
    }),
  );
  return withBase;
}

export async function getCashFlow(start: Date, end: Date, baseCurrency: string): Promise<CashFlow> {
  const rows = await baseAmountsInRange(start, end, baseCurrency);
  let income = 0;
  let expenses = 0;
  for (const r of rows) {
    if (r.baseAmount >= 0) income += r.baseAmount;
    else expenses += -r.baseAmount;
  }
  return { income, expenses, net: income - expenses };
}

export interface CategorySpendingRow {
  categoryId: string | null;
  name: string;
  parentId: string | null;
  color: string | null;
  icon: string | null;
  amount: number; // minor units, positive = spent
}

/**
 * Spending grouped at top-level category (rolling subcategories up to
 * their parent, e.g. "Rent"/"Electricity" both roll up to "Housing").
 * This is what dashboards and monthly reports show; it also sidesteps
 * generic leaf names like "Other" colliding across unrelated parents.
 */
export async function getCategorySpending(start: Date, end: Date, baseCurrency: string): Promise<CategorySpendingRow[]> {
  const rows = await baseAmountsInRange(start, end, baseCurrency);
  const map = new Map<string, CategorySpendingRow>();

  for (const r of rows) {
    if (r.baseAmount >= 0) continue; // spending only
    const root = r.category?.parent ?? r.category ?? null;
    const key = root?.id ?? "uncategorized";
    if (!map.has(key)) {
      map.set(key, {
        categoryId: root?.id ?? null,
        name: root?.name ?? "Uncategorized",
        parentId: null,
        color: root?.color ?? null,
        icon: root?.icon ?? null,
        amount: 0,
      });
    }
    map.get(key)!.amount += -r.baseAmount;
  }

  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

/** Leaf-level (subcategory) spending — used where drill-down detail matters. */
export async function getSubcategorySpending(start: Date, end: Date, baseCurrency: string): Promise<CategorySpendingRow[]> {
  const rows = await baseAmountsInRange(start, end, baseCurrency);
  const map = new Map<string, CategorySpendingRow>();

  for (const r of rows) {
    if (r.baseAmount >= 0) continue;
    const key = r.categoryId ?? "uncategorized";
    if (!map.has(key)) {
      map.set(key, {
        categoryId: r.categoryId,
        name: r.category ? (r.category.parent ? `${r.category.parent.name} · ${r.category.name}` : r.category.name) : "Uncategorized",
        parentId: r.category?.parentId ?? null,
        color: r.category?.color ?? null,
        icon: r.category?.icon ?? null,
        amount: 0,
      });
    }
    map.get(key)!.amount += -r.baseAmount;
  }

  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

export interface MonthBucket {
  label: string; // "2026-08"
  income: number;
  expenses: number;
  net: number;
}

export async function getSpendingOverTime(months: number, baseCurrency: string): Promise<MonthBucket[]> {
  const now = new Date();
  const buckets: MonthBucket[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 0, 23, 59, 59));
    const flow = await getCashFlow(start, end, baseCurrency);
    buckets.push({
      label: `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}`,
      income: flow.income,
      expenses: flow.expenses,
      net: flow.net,
    });
  }
  return buckets;
}

export interface MonthlyReport {
  year: number;
  month: number; // 1-indexed
  income: number;
  expenses: number;
  savings: number;
  savingsRate: number; // 0..1
  topCategories: CategorySpendingRow[];
  comparisonPrevMonth: CashFlow;
  comparisonAvg: CashFlow;
  comparisonLastYear: CashFlow | null;
}

export async function getMonthlyReport(year: number, month: number, baseCurrency: string): Promise<MonthlyReport> {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0, 23, 59, 59));

  const flow = await getCashFlow(start, end, baseCurrency);
  const categories = await getCategorySpending(start, end, baseCurrency);

  const prevStart = new Date(Date.UTC(year, month - 2, 1));
  const prevEnd = new Date(Date.UTC(year, month - 1, 0, 23, 59, 59));
  const prevFlow = await getCashFlow(prevStart, prevEnd, baseCurrency);

  const avgStart = new Date(Date.UTC(year, month - 7, 1));
  const avgFlow = await getCashFlow(avgStart, prevEnd, baseCurrency);
  const avgMonths = 6;

  const lastYearStart = new Date(Date.UTC(year - 1, month - 1, 1));
  const lastYearEnd = new Date(Date.UTC(year - 1, month, 0, 23, 59, 59));
  const firstTx = await db.transaction.findFirst({ orderBy: { date: "asc" } });
  const lastYearFlow = firstTx && firstTx.date <= lastYearStart ? await getCashFlow(lastYearStart, lastYearEnd, baseCurrency) : null;

  return {
    year,
    month,
    income: flow.income,
    expenses: flow.expenses,
    savings: flow.net,
    savingsRate: flow.income > 0 ? flow.net / flow.income : 0,
    topCategories: categories.slice(0, 5),
    comparisonPrevMonth: prevFlow,
    comparisonAvg: { income: avgFlow.income / avgMonths, expenses: avgFlow.expenses / avgMonths, net: avgFlow.net / avgMonths },
    comparisonLastYear: lastYearFlow,
  };
}

export async function getInsights(baseCurrency: string): Promise<string[]> {
  const now = new Date();
  const insights: string[] = [];

  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59));
  const prevStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const prevEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59));

  const [thisMonthCats, prevMonthCats, flow] = await Promise.all([
    getCategorySpending(monthStart, monthEnd, baseCurrency),
    getCategorySpending(prevStart, prevEnd, baseCurrency),
    getCashFlow(monthStart, monthEnd, baseCurrency),
  ]);

  const prevByName = new Map(prevMonthCats.map((c) => [c.name, c.amount]));
  for (const cat of thisMonthCats.slice(0, 8)) {
    const prev = prevByName.get(cat.name);
    if (prev && prev > 0) {
      const change = (cat.amount - prev) / prev;
      if (Math.abs(change) >= 0.2) {
        insights.push(
          `Your ${cat.name.toLowerCase()} spending ${change > 0 ? "increased" : "decreased"} ${Math.abs(
            Math.round(change * 100),
          )}% compared with last month.`,
        );
      }
    }
  }

  const sixMoAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 6, 1));
  const transportCat = await db.category.findFirst({ where: { name: "Transportation" } });
  if (transportCat) {
    const rows = await baseAmountsInRange(sixMoAgo, monthEnd, baseCurrency);
    const transportSpend = rows
      .filter((r) => r.categoryId === transportCat.id && r.baseAmount < 0)
      .reduce((a, r) => a + -r.baseAmount, 0);
    if (transportSpend > 0) {
      const { fromMinorUnits } = await import("@/lib/money");
      insights.push(
        `Your average monthly spending on transportation is ${fromMinorUnits(Math.round(transportSpend / 6), baseCurrency).toFixed(0)} ${baseCurrency}.`,
      );
    }
  }

  const travelCat = await db.category.findFirst({ where: { name: "Travel" } });
  if (travelCat) {
    const rows = await baseAmountsInRange(monthStart, monthEnd, baseCurrency);
    const travelSpend = rows.filter((r) => r.categoryId === travelCat.id && r.baseAmount < 0).reduce((a, r) => a + -r.baseAmount, 0);
    if (travelSpend > 0) {
      const { fromMinorUnits } = await import("@/lib/money");
      insights.push(`You spent ${fromMinorUnits(travelSpend, baseCurrency).toFixed(0)} ${baseCurrency} on travel this month.`);
    }
  }

  const largest = await db.transaction.findFirst({
    where: { date: { gte: monthStart, lte: monthEnd }, transactionType: { in: NON_TRANSFER }, amount: { lt: 0 } },
    orderBy: { amount: "asc" },
  });
  if (largest) {
    const { fromMinorUnits } = await import("@/lib/money");
    insights.push(
      `Your largest transaction this month was ${fromMinorUnits(Math.abs(largest.amount), largest.currency).toFixed(0)} ${largest.currency} for ${largest.merchant ?? largest.normalizedDescription ?? largest.originalDescription}.`,
    );
  }

  if (flow.income > 0) {
    const rate = Math.round((flow.net / flow.income) * 100);
    if (rate >= 0) insights.push(`You've saved ${rate}% of your income this month.`);
  }

  return insights;
}
