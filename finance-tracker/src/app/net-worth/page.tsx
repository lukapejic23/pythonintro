export const dynamic = "force-dynamic";

import { getNetWorthHistoryAction } from "@/actions/analytics";
import { getAllAccountBalances } from "@/lib/balances";
import { getSettings } from "@/actions/settings";
import { Card, CardHeader, CardBody, StatTile } from "@/components/ui/primitives";
import { MoneyText } from "@/components/ui/money-text";
import { NetWorthLineChart } from "@/components/charts/net-worth-line";
import { formatMoney } from "@/lib/money";
import { isLiabilityAccount } from "@/lib/balances";

export default async function NetWorthPage() {
  const settings = await getSettings();
  const [history, accounts] = await Promise.all([
    getNetWorthHistoryAction(12),
    getAllAccountBalances(),
  ]);

  const latest = history[history.length - 1];
  const previous = history[history.length - 2];
  const change = previous ? latest.netWorth - previous.netWorth : 0;

  const assetAccounts = accounts.filter((a) => !isLiabilityAccount(a.type) || a.balance >= 0);
  const liabilityAccounts = accounts.filter((a) => isLiabilityAccount(a.type) && a.balance < 0);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">Net worth</h1>
        <p className="text-sm text-[var(--text-muted)]">Base currency: {settings.baseCurrency}</p>
      </div>

      <Card className="p-6">
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">Current net worth</p>
        <div className="mt-1 text-4xl font-semibold tabular-nums text-[var(--text-primary)]">
          {formatMoney(latest.netWorth, settings.baseCurrency)}
        </div>
        {previous && (
          <MoneyText minor={change} currency={settings.baseCurrency} className="mt-1 block text-sm" />
        )}
        <div className="mt-5 grid grid-cols-2 gap-6 sm:grid-cols-2">
          <StatTile label="Assets" value={formatMoney(latest.assets, settings.baseCurrency)} />
          <StatTile label="Liabilities" value={<span className="text-[var(--status-critical)]">{formatMoney(latest.liabilities, settings.baseCurrency)}</span>} />
        </div>
      </Card>

      <Card>
        <CardHeader title="Net worth over time" subtitle="Last 12 months" />
        <CardBody>
          <NetWorthLineChart data={history.map((h) => ({ date: h.date, netWorth: h.netWorth }))} currency={settings.baseCurrency} />
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Assets" />
          <CardBody className="flex flex-col divide-y divide-[var(--border-strong)]">
            {assetAccounts.map((a) => (
              <div key={a.id} className="flex items-center justify-between py-2.5 text-sm first:pt-0 last:pb-0">
                <div>
                  <p className="font-medium text-[var(--text-primary)]">{a.name}</p>
                  <p className="text-xs text-[var(--text-muted)]">{a.institution} · {a.type.replace("_", " ").toLowerCase()}</p>
                </div>
                <span className="tabular-nums">{formatMoney(a.balance, a.currency)}</span>
              </div>
            ))}
            {assetAccounts.length === 0 && <p className="py-4 text-center text-sm text-[var(--text-muted)]">No asset accounts.</p>}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Liabilities" />
          <CardBody className="flex flex-col divide-y divide-[var(--border-strong)]">
            {liabilityAccounts.map((a) => (
              <div key={a.id} className="flex items-center justify-between py-2.5 text-sm first:pt-0 last:pb-0">
                <div>
                  <p className="font-medium text-[var(--text-primary)]">{a.name}</p>
                  <p className="text-xs text-[var(--text-muted)]">{a.institution} · {a.type.replace("_", " ").toLowerCase()}</p>
                </div>
                <span className="tabular-nums text-[var(--status-critical)]">{formatMoney(a.balance, a.currency)}</span>
              </div>
            ))}
            {liabilityAccounts.length === 0 && <p className="py-4 text-center text-sm text-[var(--text-muted)]">No outstanding liabilities.</p>}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
