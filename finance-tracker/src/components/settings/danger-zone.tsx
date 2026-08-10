"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/primitives";
import { deleteAllFinancialData, resetDemoDataAction, loadDemoData } from "@/actions/settings";
import { AlertTriangle } from "lucide-react";

export function DangerZone({ hasDemoData }: { hasDemoData: boolean }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function deleteAll() {
    if (!confirm("This permanently deletes every account, transaction, budget, and import — there is no undo. Continue?")) return;
    if (!confirm("Are you absolutely sure? This cannot be reversed.")) return;
    startTransition(async () => {
      await deleteAllFinancialData();
      router.refresh();
    });
  }

  function resetDemo() {
    startTransition(async () => {
      await resetDemoDataAction();
      router.refresh();
    });
  }

  function loadDemo() {
    startTransition(async () => {
      await loadDemoData();
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between rounded-lg border border-[var(--border-strong)] p-3">
        <div>
          <p className="text-sm font-medium text-[var(--text-primary)]">Demo data</p>
          <p className="text-xs text-[var(--text-muted)]">
            {hasDemoData ? "Reset demo accounts and transactions back to their starting state." : "Load sample accounts and transactions to explore the app."}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={hasDemoData ? resetDemo : loadDemo} disabled={pending}>
          {hasDemoData ? "Reset demo data" : "Load demo data"}
        </Button>
      </div>

      <div className="flex items-center justify-between rounded-lg border border-[var(--status-critical)]/30 bg-[color-mix(in_srgb,var(--status-critical)_6%,transparent)] p-3">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-medium text-[var(--status-critical)]"><AlertTriangle size={14} /> Delete all financial data</p>
          <p className="text-xs text-[var(--text-muted)]">Permanently removes every account, transaction, budget, and import batch. Categories and rules are kept.</p>
        </div>
        <Button variant="danger" size="sm" onClick={deleteAll} disabled={pending}>Delete everything</Button>
      </div>
    </div>
  );
}
