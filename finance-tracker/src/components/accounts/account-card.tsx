import Link from "next/link";
import { CreditCard, Wallet, Landmark, PiggyBank, TrendingUp, CircleDollarSign } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { MoneyText } from "@/components/ui/money-text";
import type { AccountWithBalance } from "@/lib/balances";
import { AccountType } from "@/generated/prisma/enums";

const ICONS: Record<AccountType, typeof Wallet> = {
  CURRENT: Landmark,
  SAVINGS: PiggyBank,
  CREDIT_CARD: CreditCard,
  INVESTMENT: TrendingUp,
  CASH: Wallet,
  OTHER: CircleDollarSign,
};

export function AccountCard({ account }: { account: AccountWithBalance }) {
  const Icon = ICONS[account.type];
  return (
    <Link href={`/accounts/${account.id}`}>
      <Card className="flex h-full flex-col justify-between gap-4 p-4 transition-shadow hover:shadow-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
              style={{ background: account.color ?? "var(--accent)" }}
            >
              <Icon size={15} />
            </div>
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">{account.name}</p>
              <p className="text-xs text-[var(--text-muted)]">{account.institution}</p>
            </div>
          </div>
          {!account.isActive && <span className="text-xs text-[var(--text-muted)]">Inactive</span>}
        </div>
        <div>
          <MoneyText minor={account.balance} currency={account.currency} showSign={false} className="text-xl font-semibold" />
          <span className="ml-1.5 text-xs text-[var(--text-muted)]">{account.currency}</span>
        </div>
        {account.accountNumberMasked && (
          <p className="text-xs text-[var(--text-muted)]">{account.accountNumberMasked}</p>
        )}
      </Card>
    </Link>
  );
}
