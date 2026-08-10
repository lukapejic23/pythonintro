import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getAccountBalance } from "@/lib/balances";
import { listReconciliations } from "@/actions/reconciliation";
import { Card, CardHeader, CardBody, Badge } from "@/components/ui/primitives";
import { MoneyText } from "@/components/ui/money-text";
import { AccountActions } from "@/components/accounts/account-actions";
import { ReconciliationPanel } from "@/components/accounts/reconciliation-panel";
import { ArrowLeft } from "lucide-react";

export default async function AccountDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const account = await db.account.findUnique({ where: { id } });
  if (!account) notFound();

  const [balance, transactions, transactionCount, reconciliations] = await Promise.all([
    getAccountBalance(id),
    db.transaction.findMany({ where: { accountId: id }, orderBy: { date: "desc" }, take: 15, include: { category: true } }),
    db.transaction.count({ where: { accountId: id } }),
    listReconciliations(id),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/accounts" className="mb-3 inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]">
          <ArrowLeft size={13} /> Back to accounts
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-[var(--text-primary)]">{account.name}</h1>
              {!account.isActive && <Badge>Inactive</Badge>}
              {account.isDemo && <Badge tone="accent">Demo data</Badge>}
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              {account.institution} · {account.type.replace("_", " ").toLowerCase()} · {account.currency}
              {account.accountNumberMasked && ` · ${account.accountNumberMasked}`}
            </p>
          </div>
          <AccountActions
            account={{
              id: account.id, name: account.name, institution: account.institution,
              type: account.type, currency: account.currency,
              openingBalance: account.openingBalance / 100, isActive: account.isActive,
            }}
            transactionCount={transactionCount}
          />
        </div>
      </div>

      <Card className="p-6">
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">Current balance</p>
        <MoneyText minor={balance} currency={account.currency} showSign={false} className="mt-1 block text-3xl font-semibold" />
      </Card>

      <Card>
        <CardHeader title="Recent transactions" action={<Link href={`/transactions?accountId=${id}`} className="text-xs font-medium text-[var(--accent)] hover:underline">View all</Link>} />
        <CardBody>
          {transactions.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--text-muted)]">No transactions yet.</p>
          ) : (
            <table className="w-full text-sm">
              <tbody>
                {transactions.map((t) => (
                  <tr key={t.id} className="border-t border-[var(--border-strong)] first:border-t-0">
                    <td className="py-2.5 pr-3 text-[var(--text-secondary)]">{t.date.toLocaleDateString()}</td>
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-[var(--text-primary)]">{t.merchant ?? t.normalizedDescription}</p>
                      {t.category && <p className="text-xs text-[var(--text-muted)]">{t.category.name}</p>}
                    </td>
                    <td className="py-2.5 text-right"><MoneyText minor={t.amount} currency={t.currency} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Reconciliation" subtitle="Compare this account against a bank statement balance" />
        <CardBody>
          <ReconciliationPanel
            accountId={id}
            currency={account.currency}
            currentAppBalance={balance}
            history={reconciliations}
          />
        </CardBody>
      </Card>
    </div>
  );
}
