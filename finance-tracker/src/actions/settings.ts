"use server";

import { db } from "@/lib/db";
import { recomputeAllConversions, setManualExchangeRate as setManualRate } from "@/lib/currency";
import { seedDemoData, resetDemoData as resetDemo } from "@/lib/demo-seed";
import { revalidatePath } from "next/cache";

export async function getSettings() {
  const settings = await db.settings.findUnique({ where: { id: 1 } });
  if (settings) return settings;
  return db.settings.create({ data: { id: 1 } });
}

export async function updateBaseCurrency(currency: string) {
  await db.settings.upsert({
    where: { id: 1 },
    create: { id: 1, baseCurrency: currency.toUpperCase() },
    update: { baseCurrency: currency.toUpperCase() },
  });
  await recomputeAllConversions(currency.toUpperCase());
  revalidatePath("/");
  revalidatePath("/dashboard");
}

export async function setManualExchangeRate(from: string, to: string, date: string, rate: number) {
  await setManualRate(from, to, new Date(date), rate);
  revalidatePath("/settings");
}

export async function listExchangeRates(currency: string) {
  return db.exchangeRate.findMany({
    where: { OR: [{ fromCurrency: currency.toUpperCase() }, { toCurrency: currency.toUpperCase() }] },
    orderBy: { date: "desc" },
    take: 60,
  });
}

/** Wipe all transactions/accounts/imports/budgets while keeping category & rule configuration. */
export async function deleteAllFinancialData() {
  await db.$transaction([
    db.transferMatch.deleteMany(),
    db.transaction.deleteMany(),
    db.reconciliation.deleteMany(),
    db.recurringSeries.deleteMany(),
    db.budget.deleteMany(),
    db.importBatch.deleteMany(),
    db.importProfile.deleteMany(),
    db.netWorthSnapshot.deleteMany(),
    db.account.deleteMany(),
  ]);
  await db.settings.update({ where: { id: 1 }, data: { demoDataLoaded: false } }).catch(() => undefined);
  revalidatePath("/");
}

export async function loadDemoData() {
  await seedDemoData();
  revalidatePath("/");
}

export async function resetDemoDataAction() {
  await resetDemo();
  revalidatePath("/");
}
