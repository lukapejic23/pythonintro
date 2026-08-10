import { getMonthlyReportAction, getSpendingOverTimeAction } from "@/actions/analytics";
import { getCategorySpending, getInsights } from "@/lib/analytics";
import { getSettings } from "@/actions/settings";
import { Card, CardHeader, CardBody, Badge } from "@/components/ui/primitives";
import { MoneyText } from "@/components/ui/money-text";
import { MonthSelector } from "@/components/analytics/month-selector";
import { RangeSelector } from "@/components/analytics/range-selector";
import { SpendingOverTimeChart } from "@/components/charts/spending-over-time";
import { CategoryDonut } from "@/components/charts/category-donut";
import { formatMoney } from "@/lib/money";
import { Lightbulb } from "lucide-react";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const now = new Date();
  const year = Number(sp.year) || now.getUTCFullYear();
  const month = Number(sp.month) || now.getUTCMonth() + 1;
  const range = Number(sp.range) || 6;

  const settings = await getSettings();
  const [report, trend, insights] = await Promise.all([
    getMonthlyReportAction(year, month),
    getSpendingOverTimeAction(range),
    getInsights(settings.baseCurrency),
  ]);

  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59));
  const categorySpending = await getCategorySpending(monthStart, monthEnd, settings.baseCurrency);

  function pctChange(current: number, base: number): string {
    if (base === 0) return "—";
    const pct = Math.round(((current - base) / base) * 100);
    return `${pct > 0 ? "+" : ""}${pct}%`;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Analytics</h1>
          <p className="text-sm text-[var(--text-muted)]">Monthly reports and spending trends</p>
        </div>
        <MonthSelector year={year} month={month} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 p-6">
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
            <div>
              <p className="text-xs text-[var(--text-muted)]">Income</p>
              <p className="text-lg font-semibold tabular-nums">{formatMoney(report.income, settings.baseCurrency)}</p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">Expenses</p>
              <p className="text-lg font-semibold tabular-nums">{formatMoney(report.expenses, settings.baseCurrency)}</p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">Savings</p>
              <MoneyText minor={report.savings} currency={settings.baseCurrency} className="text-lg font-semibold" />
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">Savings rate</p>
              <p className="text-lg font-semibold tabular-nums">{Math.round(report.savingsRate * 100)}%</p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <ComparisonRow label="vs. previous month" current={report.expenses} base={report.comparisonPrevMonth.expenses} currency={settings.baseCurrency} pctChange={pctChange} />
            <ComparisonRow label="vs. 6-month average" current={report.expenses} base={report.comparisonAvg.expenses} currency={settings.baseCurrency} pctChange={pctChange} />
            {report.comparisonLastYear && (
              <ComparisonRow label="vs. same month last year" current={report.expenses} base={report.comparisonLastYear.expenses} currency={settings.baseCurrency} pctChange={pctChange} />
            )}
          </div>

          <div className="mt-6">
            <p className="mb-2 text-xs font-medium text-[var(--text-muted)]">Top categories</p>
            <ol className="flex flex-col gap-2">
              {report.topCategories.map((c, i) => (
                <li key={c.categoryId ?? i} className="flex items-center justify-between text-sm">
                  <span className="text-[var(--text-secondary)]">{i + 1}. {c.name}</span>
                  <span className="tabular-nums font-medium">{formatMoney(c.amount, settings.baseCurrency)}</span>
                </li>
              ))}
              {report.topCategories.length === 0 && <p className="text-sm text-[var(--text-muted)]">No spending this month.</p>}
            </ol>
          </div>
        </Card>

        <Card>
          <CardHeader title="Spending by category" />
          <CardBody>
            <CategoryDonut
              data={categorySpending.map((c) => ({ id: c.categoryId ?? "uncategorized", name: c.name, amount: c.amount }))}
              currency={settings.baseCurrency}
            />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Spending over time" action={<RangeSelector current={range} />} />
        <CardBody>
          <SpendingOverTimeChart data={trend} currency={settings.baseCurrency} />
        </CardBody>
      </Card>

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
    </div>
  );
}

function ComparisonRow({
  label, current, base, currency, pctChange,
}: {
  label: string; current: number; base: number; currency: string; pctChange: (c: number, b: number) => string;
}) {
  const change = pctChange(current, base);
  const isIncrease = change.startsWith("+");
  return (
    <div className="rounded-lg bg-[var(--surface-2)] px-3 py-2.5">
      <p className="text-xs text-[var(--text-muted)]">{label}</p>
      <div className="mt-0.5 flex items-baseline justify-between">
        <span className="text-sm tabular-nums">{formatMoney(base, currency)}</span>
        <Badge tone={isIncrease ? "critical" : "good"}>{change}</Badge>
      </div>
    </div>
  );
}
