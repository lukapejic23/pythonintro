import { db } from "@/lib/db";
import { getAccountBalance } from "@/lib/balances";

export async function runReconciliation(accountId: string, asOfDate: Date, bankBalance: number, notes?: string) {
  const appBalance = await getAccountBalance(accountId, asOfDate);
  const difference = bankBalance - appBalance;
  const status = difference === 0 ? "RECONCILED" : "DIFFERENCE";

  return db.reconciliation.create({
    data: { accountId, asOfDate, bankBalance, appBalance, difference, status, notes },
  });
}

export async function listReconciliations(accountId: string) {
  return db.reconciliation.findMany({ where: { accountId }, orderBy: { asOfDate: "desc" } });
}
