import { db } from "@/lib/db";
import { AccountType } from "@/generated/prisma/enums";

/**
 * An account's balance is opening balance + the sum of every transaction
 * posted to it (in the account's own currency) — including transfer legs,
 * which really did move money in or out of that specific account. Only
 * the *spending/income* aggregations (dashboard, budgets, analytics)
 * exclude transfers; the balance never does, or it would drift from the
 * real bank balance.
 */
export async function getAccountBalance(accountId: string, asOfDate?: Date): Promise<number> {
  const account = await db.account.findUniqueOrThrow({ where: { id: accountId } });
  const sum = await db.transaction.aggregate({
    where: { accountId, ...(asOfDate ? { date: { lte: asOfDate } } : {}) },
    _sum: { amount: true },
  });
  return account.openingBalance + (sum._sum.amount ?? 0);
}

export interface AccountWithBalance {
  id: string;
  name: string;
  institution: string;
  type: AccountType;
  currency: string;
  balance: number;
  isActive: boolean;
  isDemo: boolean;
  accountNumberMasked: string | null;
  color: string | null;
}

export async function getAllAccountBalances(includeInactive = true): Promise<AccountWithBalance[]> {
  const accounts = await db.account.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  const sums = await db.transaction.groupBy({
    by: ["accountId"],
    _sum: { amount: true },
  });
  const sumByAccount = new Map(sums.map((s) => [s.accountId, s._sum.amount ?? 0]));

  return accounts.map((a) => ({
    id: a.id,
    name: a.name,
    institution: a.institution,
    type: a.type,
    currency: a.currency,
    balance: a.openingBalance + (sumByAccount.get(a.id) ?? 0),
    isActive: a.isActive,
    isDemo: a.isDemo,
    accountNumberMasked: a.accountNumberMasked,
    color: a.color,
  }));
}

export function isLiabilityAccount(type: AccountType): boolean {
  return type === AccountType.CREDIT_CARD;
}
