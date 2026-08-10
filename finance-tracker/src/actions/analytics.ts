"use server";

import { getCashFlow, getCategorySpending, getSpendingOverTime, getMonthlyReport, getInsights } from "@/lib/analytics";
import { computeNetWorthAsOf, getNetWorthHistory } from "@/lib/networth";
import { getAllAccountBalances } from "@/lib/balances";
import { getSettings } from "@/actions/settings";

export async function getDashboardData(range: { months: number } = { months: 6 }) {
  const settings = await getSettings();
  const base = settings.baseCurrency;
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59));

  const [netWorth, cashFlow, categorySpending, spendingOverTime, accounts, insights] = await Promise.all([
    computeNetWorthAsOf(now, base),
    getCashFlow(monthStart, monthEnd, base),
    getCategorySpending(monthStart, monthEnd, base),
    getSpendingOverTime(range.months, base),
    getAllAccountBalances(),
    getInsights(base),
  ]);

  return { baseCurrency: base, netWorth, cashFlow, categorySpending, spendingOverTime, accounts, insights };
}

export async function getMonthlyReportAction(year: number, month: number) {
  const settings = await getSettings();
  return getMonthlyReport(year, month, settings.baseCurrency);
}

export async function getNetWorthHistoryAction(months: number) {
  const settings = await getSettings();
  return getNetWorthHistory(months, settings.baseCurrency);
}

export async function getSpendingOverTimeAction(months: number) {
  const settings = await getSettings();
  return getSpendingOverTime(months, settings.baseCurrency);
}

export async function getCategorySpendingAction(dateFrom: string, dateTo: string) {
  const settings = await getSettings();
  return getCategorySpending(new Date(dateFrom), new Date(dateTo), settings.baseCurrency);
}
