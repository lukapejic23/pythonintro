import { db } from "@/lib/db";
import { AccountType } from "@/generated/prisma/enums";
import { convertMinorAmount } from "@/lib/currency";
import { isLiabilityAccount } from "@/lib/balances";

export interface NetWorthBreakdown {
  date: Date;
  assets: number; // minor units, base currency
  liabilities: number; // minor units, base currency (positive number)
  netWorth: number;
  byType: Record<AccountType, number>;
}

async function accountBalanceAsOf(accountId: string, openingBalance: number, asOfDate: Date): Promise<number> {
  const sum = await db.transaction.aggregate({
    where: { accountId, date: { lte: asOfDate } },
    _sum: { amount: true },
  });
  return openingBalance + (sum._sum.amount ?? 0);
}

export async function computeNetWorthAsOf(asOfDate: Date, baseCurrency: string): Promise<NetWorthBreakdown> {
  const accounts = await db.account.findMany();

  let assets = 0;
  let liabilities = 0;
  const byType = {} as Record<AccountType, number>;

  for (const account of accounts) {
    const balance = await accountBalanceAsOf(account.id, account.openingBalance, asOfDate);
    const { convertedMinor } = await convertMinorAmount(balance, account.currency, baseCurrency, asOfDate);

    byType[account.type] = (byType[account.type] ?? 0) + convertedMinor;

    if (isLiabilityAccount(account.type)) {
      // Credit card balances are typically negative (money owed); a
      // liability is the positive magnitude of that debt.
      liabilities += Math.max(0, -convertedMinor);
      assets += Math.max(0, convertedMinor);
    } else {
      assets += convertedMinor;
    }
  }

  return { date: asOfDate, assets, liabilities, netWorth: assets - liabilities, byType };
}

export async function getNetWorthHistory(monthsBack: number, baseCurrency: string): Promise<NetWorthBreakdown[]> {
  const points: Date[] = [];
  const now = new Date();
  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 0)); // month-end
    if (d > now) d.setTime(now.getTime());
    points.push(d);
  }

  const results: NetWorthBreakdown[] = [];
  for (const date of points) {
    results.push(await computeNetWorthAsOf(date, baseCurrency));
  }
  return results;
}
