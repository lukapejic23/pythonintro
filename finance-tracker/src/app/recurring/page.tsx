export const dynamic = "force-dynamic";

import { listRecurringSeries } from "@/actions/recurring";
import { Card, CardBody, EmptyState, Badge } from "@/components/ui/primitives";
import { MoneyText } from "@/components/ui/money-text";
import { RecurringToolbar } from "@/components/recurring/recurring-toolbar";
import { DeactivateButton } from "@/components/recurring/deactivate-button";
import { Repeat } from "lucide-react";
import { formatMoney } from "@/lib/money";

const FREQUENCY_LABELS: Record<string, string> = {
  WEEKLY: "Weekly", BIWEEKLY: "Biweekly", MONTHLY: "Monthly", QUARTERLY: "Quarterly", ANNUAL: "Annual", IRREGULAR: "Irregular",
};

export default async function RecurringPage() {
  const series = await listRecurringSeries();

  const monthlyTotal = series
    .filter((s) => s.approxAmount < 0)
    .reduce((sum, s) => {
      const factor = { WEEKLY: 4.33, BIWEEKLY: 2.17, MONTHLY: 1, QUARTERLY: 1 / 3, ANNUAL: 1 / 12, IRREGULAR: 1 }[s.frequency] ?? 1;
      return sum + Math.abs(s.approxAmount) * factor;
    }, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Recurring payments</h1>
          <p className="text-sm text-[var(--text-muted)]">
            {series.length} tracked · roughly {formatMoney(Math.round(monthlyTotal), "EUR")}/month
          </p>
        </div>
        <RecurringToolbar />
      </div>

      {series.length === 0 ? (
        <EmptyState
          icon={<Repeat size={28} />}
          title="No recurring payments detected yet"
          description="Run detection to scan your transaction history for subscriptions, rent, salary, and other repeating payments."
        />
      ) : (
        <Card>
          <CardBody>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[var(--text-muted)]">
                  <th className="pb-2 font-medium">Merchant</th>
                  <th className="pb-2 font-medium">Amount</th>
                  <th className="pb-2 font-medium">Frequency</th>
                  <th className="pb-2 font-medium">Next expected</th>
                  <th className="pb-2 font-medium">Account</th>
                  <th className="pb-2 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {series.map((s) => (
                  <tr key={s.id} className="border-t border-[var(--border-strong)]">
                    <td className="py-2.5 font-medium text-[var(--text-primary)]">
                      {s.merchant} {s.isManual && <Badge className="ml-1.5">Manual</Badge>}
                    </td>
                    <td className="py-2.5"><MoneyText minor={s.approxAmount} currency={s.currency} /></td>
                    <td className="py-2.5 text-[var(--text-secondary)]">{FREQUENCY_LABELS[s.frequency]}</td>
                    <td className="py-2.5 text-[var(--text-secondary)]">{s.nextExpectedDate?.toLocaleDateString() ?? "—"}</td>
                    <td className="py-2.5 text-[var(--text-secondary)]">{s.account?.name ?? "—"}</td>
                    <td className="py-2.5"><DeactivateButton id={s.id} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
