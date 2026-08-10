"use server";

import { db } from "@/lib/db";
import { detectRecurringSeries } from "@/lib/recurring";
import { revalidatePath } from "next/cache";

export async function listRecurringSeries() {
  return db.recurringSeries.findMany({
    where: { active: true },
    include: { account: true, category: true },
    orderBy: { nextExpectedDate: "asc" },
  });
}

export async function runDetectRecurring() {
  const count = await detectRecurringSeries();
  revalidatePath("/recurring");
  return count;
}

export async function markTransactionRecurring(transactionId: string, frequency: "WEEKLY" | "BIWEEKLY" | "MONTHLY" | "QUARTERLY" | "ANNUAL") {
  const t = await db.transaction.findUniqueOrThrow({ where: { id: transactionId } });
  const series = await db.recurringSeries.create({
    data: {
      merchant: t.merchant ?? t.normalizedDescription ?? t.originalDescription,
      accountId: t.accountId,
      categoryId: t.categoryId,
      approxAmount: t.amount,
      currency: t.currency,
      frequency,
      isManual: true,
      active: true,
    },
  });
  await db.transaction.update({ where: { id: t.id }, data: { recurringSeriesId: series.id } });
  revalidatePath("/recurring");
  revalidatePath("/transactions");
  return series;
}

export async function deactivateRecurringSeries(id: string) {
  await db.recurringSeries.update({ where: { id }, data: { active: false } });
  revalidatePath("/recurring");
}
