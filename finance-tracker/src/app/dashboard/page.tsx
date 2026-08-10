export const dynamic = "force-dynamic";

import { getDashboardData } from "@/actions/analytics";
import { Card, CardHeader, CardBody, StatTile, EmptyState } from "@/components/ui/primitives";
import { MoneyText } from "@/components/ui/money-text";
import { CategoryDonut } from "@/components/charts/category-donut";
import { SpendingOverTimeChart } from "@/components/charts/spending-over-time";
import { AccountCard } from "@/components/accounts/account-card";
import { formatMoney } from "@/lib/money";
import { Lightbulb, Wallet } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/primitives";

export default async function DashboardPage() {
  const data = await getDashboardData({ months: 6 });
  const { baseCurrency, netWorth, cashFlow, categorySpending, spendingOverTime, accounts, insights } = data;

  const cash = accounts
    .filter((a) => a.type === "CURRENT" || a.type === "CASH")
    .reduce((sum, a) => sum + a.balance, 0);
  const savings = accounts.filter((a) => a.type === "SAVINGS").reduce((sum, a) => sum + a.balance, 0);
  const investments = accounts.filter((a) => a.type === "INVESTMENT").reduce((sum, a) => sum + a.balance, 0);
  const creditLiabilities = netWorth.liabilities;

  if (accounts.length === 0) {
    return (
      <EmptyState
        icon={<Wallet size={28} />}
        title="No accounts yet"
        description="Add your first account or load demo data to see your dashboard come together."
        action={
          <div className="flex gap-2">
            <Link href="/accounts"><Button>Add an account</Button></Link>
            <Link href="/import"><Button variant="secondary">Import a statement</Button></Link>
          </div>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Dashboard</h1>
          <p className="text-sm text-[var(--text-muted)]">Base currency: {baseCurrency}</p>
        </div>
      </div>

      <Card className="p-6">
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">Net worth</p>
        <div className="mt-1 text-4xl font-semibold tabular-nums text-[var(--text-primary)]">
          {formatMoney(netWorth.netWorth, baseCurrency)}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-6 sm:grid-cols-4">
          <StatTile label="Total cash" value={formatMoney(cash, baseCurrency, { compact: true })} />
          <StatTile label="Savings" value={formatMoney(savings, baseCurrency, { compact: true })} />
          <StatTile
            label="Credit card liabilities"
            value={<span className="text-[var(--status-critical)]">{formatMoney(creditLiabilities, baseCurrency, { compact: true })}</span>}
          />
          <StatTile label="Investments" value={formatMoney(investments, baseCurrency, { compact: true })} />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Monthly cash flow" subtitle="This month, by income vs. expenses" />
          <CardBody>
            <div className="mb-4 grid grid-cols-3 gap-4">
              <StatTile label="Income" value={<MoneyText minor={cashFlow.income} currency={baseCurrency} muted className="text-lg" />} />
              <StatTile label="Expenses" value={<MoneyText minor={-cashFlow.expenses} currency={baseCurrency} muted className="text-lg" />} />
              <StatTile label="Net" value={<MoneyText minor={cashFlow.net} currency={baseCurrency} className="text-lg" />} />
            </div>
            <SpendingOverTimeChart data={spendingOverTime} currency={baseCurrency} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Spending by category" subtitle="This month" />
          <CardBody>
            <CategoryDonut
              data={categorySpending.map((c) => ({ id: c.categoryId ?? "uncategorized", name: c.name, amount: c.amount }))}
              currency={baseCurrency}
            />
          </CardBody>
        </Card>
      </div>

      {insights.length > 0 && (
        <Card>
          <CardHeader title="Insights" />
          <CardBody className="flex flex-col gap-2.5">
            {insights.map((text, i) => (
              <div key={i} className="flex items-start gap-2.5 text-sm text-[var(--text-secondary)]">
                <Lightbulb size={15} className="mt-0.5 shrink-0 text-[var(--status-warning)]" />
                <span>{text}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      )}

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Account balances</h2>
          <Link href="/accounts" className="text-xs font-medium text-[var(--accent)] hover:underline">
            Manage accounts
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {accounts.map((a) => (
            <AccountCard key={a.id} account={a} />
          ))}
        </div>
      </div>
    </div>
  );
}
