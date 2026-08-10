"use server";

import { runReconciliation, listReconciliations as listRecon } from "@/lib/reconciliation";
import { toMinorUnits } from "@/lib/money";
import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";

export async function reconcileAccount(accountId: string, asOfDate: string, bankBalance: number, notes?: string) {
  const account = await db.account.findUniqueOrThrow({ where: { id: accountId } });
  const result = await runReconciliation(accountId, new Date(asOfDate), toMinorUnits(bankBalance, account.currency), notes);
  revalidatePath("/accounts");
  return result;
}

export async function listReconciliations(accountId: string) {
  return listRecon(accountId);
}
