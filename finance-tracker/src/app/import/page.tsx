export const dynamic = "force-dynamic";

import Link from "next/link";
import { listAccounts } from "@/actions/accounts";
import { listImportBatches } from "@/actions/import";
import { ImportWizard } from "@/components/import/import-wizard";
import { Card, CardHeader, CardBody, Badge } from "@/components/ui/primitives";

export default async function ImportPage() {
  const [accounts, batches] = await Promise.all([listAccounts(), listImportBatches()]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Import statements</h1>
          <p className="text-sm text-[var(--text-muted)]">Upload a CSV or Excel bank statement — parsed locally by this app.</p>
        </div>
        <Link href="/import/profiles" className="text-xs font-medium text-[var(--accent)] hover:underline">Manage import profiles</Link>
      </div>

      <ImportWizard accounts={accounts.map((a) => ({ id: a.id, name: a.name, institution: a.institution, currency: a.currency }))} />

      {batches.length > 0 && (
        <Card>
          <CardHeader title="Import history" />
          <CardBody>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[var(--text-muted)]">
                  <th className="pb-2 font-medium">File</th>
                  <th className="pb-2 font-medium">Account</th>
                  <th className="pb-2 font-medium">Date</th>
                  <th className="pb-2 font-medium">Imported</th>
                  <th className="pb-2 font-medium">Duplicates</th>
                  <th className="pb-2 font-medium">Errors</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id} className="border-t border-[var(--border-strong)]">
                    <td className="py-2">{b.filename}</td>
                    <td className="py-2 text-[var(--text-secondary)]">{b.account.name}</td>
                    <td className="py-2 text-[var(--text-secondary)]">{b.importedAt.toLocaleDateString()}</td>
                    <td className="py-2"><Badge tone="good">{b.importedCount}</Badge></td>
                    <td className="py-2">{b.duplicateCount > 0 ? <Badge tone="warning">{b.duplicateCount}</Badge> : "—"}</td>
                    <td className="py-2">{b.errorCount > 0 ? <Badge tone="critical">{b.errorCount}</Badge> : "—"}</td>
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
