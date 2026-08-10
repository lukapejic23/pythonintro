export const dynamic = "force-dynamic";

import Link from "next/link";
import { getSettings, listExchangeRates } from "@/actions/settings";
import { listCategoriesTree } from "@/actions/categories";
import { listRules } from "@/actions/rules";
import { getTransferCandidates } from "@/actions/transfers";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, Button } from "@/components/ui/primitives";
import { BaseCurrencyForm } from "@/components/settings/base-currency-form";
import { CategoryManager } from "@/components/settings/category-manager";
import { RulesManager } from "@/components/settings/rules-manager";
import { TransferMatchingPanel } from "@/components/settings/transfer-matching-panel";
import { ExchangeRatePanel } from "@/components/settings/exchange-rate-panel";
import { DangerZone } from "@/components/settings/danger-zone";
import { Download } from "lucide-react";

export default async function SettingsPage() {
  const settings = await getSettings();
  const defaultRateCurrency = settings.baseCurrency === "USD" ? "EUR" : "USD";

  const [categoryTree, rules, transferCandidates, hasDemoData, allRates] = await Promise.all([
    listCategoriesTree(),
    listRules(),
    getTransferCandidates(),
    db.account.count({ where: { isDemo: true } }).then((c) => c > 0),
    listExchangeRates(defaultRateCurrency),
  ]);
  const initialRates = allRates.filter((r) => r.fromCurrency === defaultRateCurrency && r.toCurrency === settings.baseCurrency);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">Settings</h1>
        <p className="text-sm text-[var(--text-muted)]">Currency, categories, rules, data, and privacy.</p>
      </div>

      <Card>
        <CardHeader title="Base currency" subtitle="Used to convert and total balances across accounts on the dashboard" />
        <CardBody><BaseCurrencyForm current={settings.baseCurrency} /></CardBody>
      </Card>

      <Card>
        <CardHeader title="Categories" subtitle="Default categories plus any custom ones you add" />
        <CardBody><CategoryManager tree={categoryTree} /></CardBody>
      </Card>

      <Card>
        <CardHeader title="Categorization rules" subtitle="Automatically categorize future imports based on description or merchant" />
        <CardBody>
          <RulesManager
            rules={rules.map((r) => ({ id: r.id, field: r.field, operator: r.operator, value: r.value, active: r.active, category: r.category }))}
            categories={categoryTree.flatMap((p) => p.children.map((c) => ({ id: c.id, name: `${p.name} · ${c.name}` })))}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Transfer matching"
          subtitle="Internal transfers and credit-card payments between your own accounts, excluded from spending totals"
        />
        <CardBody><TransferMatchingPanel candidates={transferCandidates} /></CardBody>
      </Card>

      <Card>
        <CardHeader title="Exchange rates" subtitle={`Manual overrides take priority over the built-in rate table (converting to ${settings.baseCurrency})`} />
        <CardBody><ExchangeRatePanel baseCurrency={settings.baseCurrency} initialRates={initialRates} /></CardBody>
      </Card>

      <Card>
        <CardHeader title="Import profiles" subtitle="Saved column mappings for recognized bank statement formats" action={
          <Link href="/import/profiles"><Button variant="secondary" size="sm">Manage</Button></Link>
        } />
      </Card>

      <Card>
        <CardHeader title="Export data" subtitle="Download budgets, account balances, or this month's report" />
        <CardBody className="flex flex-wrap gap-2">
          <a href="/api/export/budgets?format=csv"><Button variant="secondary" size="sm"><Download size={13} /> Budgets CSV</Button></a>
          <a href="/api/export/balances?format=csv"><Button variant="secondary" size="sm"><Download size={13} /> Balances CSV</Button></a>
          <a href="/api/export/monthly-report?format=csv"><Button variant="secondary" size="sm"><Download size={13} /> Monthly report CSV</Button></a>
          <a href="/api/export/transactions?format=csv"><Button variant="secondary" size="sm"><Download size={13} /> All transactions CSV</Button></a>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Data & privacy" subtitle="Bank statements are parsed locally by this app and never sent to a third-party service" />
        <CardBody><DangerZone hasDemoData={hasDemoData} /></CardBody>
      </Card>
    </div>
  );
}
