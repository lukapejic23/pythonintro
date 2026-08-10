export const dynamic = "force-dynamic";

import { getAllAccountBalances } from "@/lib/balances";
import { AccountCard } from "@/components/accounts/account-card";
import { AccountFormModal } from "@/components/accounts/account-form-modal";
import { EmptyState } from "@/components/ui/primitives";
import { Wallet } from "lucide-react";

export default async function AccountsPage() {
  const accounts = await getAllAccountBalances();
  const active = accounts.filter((a) => a.isActive);
  const inactive = accounts.filter((a) => !a.isActive);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Accounts</h1>
          <p className="text-sm text-[var(--text-muted)]">
            {accounts.length} account{accounts.length === 1 ? "" : "s"} across{" "}
            {new Set(accounts.map((a) => a.currency)).size} currenc{new Set(accounts.map((a) => a.currency)).size === 1 ? "y" : "ies"}
          </p>
        </div>
        <AccountFormModal buttonLabel="Add account" />
      </div>

      {accounts.length === 0 ? (
        <EmptyState
          icon={<Wallet size={28} />}
          title="No accounts yet"
          description="Add a bank account, card, or cash wallet to start tracking transactions."
          action={<AccountFormModal buttonLabel="Add your first account" />}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {active.map((a) => (
              <AccountCard key={a.id} account={a} />
            ))}
          </div>
          {inactive.length > 0 && (
            <div>
              <h2 className="mb-3 text-sm font-semibold text-[var(--text-muted)]">Inactive accounts</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 opacity-60">
                {inactive.map((a) => (
                  <AccountCard key={a.id} account={a} />
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
