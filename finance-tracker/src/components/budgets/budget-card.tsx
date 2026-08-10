"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Card, ProgressBar, Badge } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/money";
import { deleteBudget } from "@/actions/budgets";
import { Trash2, AlertTriangle } from "lucide-react";
import type { BudgetStatus } from "@/lib/budgets";

export function BudgetCard({ status }: { status: BudgetStatus }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const tone = status.isExceeded ? "critical" : status.percentUsed > 0.85 ? "warning" : "accent";
  const willExceed = !status.isExceeded && status.projectedDifference > 0;

  function remove() {
    if (!confirm(`Delete the ${status.name} budget?`)) return;
    startTransition(async () => {
      await deleteBudget(status.id);
      router.refresh();
    });
  }

  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-[var(--text-primary)]">{status.name}</p>
          <p className="text-xs text-[var(--text-muted)]">
            {formatMoney(status.spent, status.currency)} of {formatMoney(status.budget, status.currency)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {status.isExceeded ? (
            <Badge tone="critical"><AlertTriangle size={11} /> Exceeded by {formatMoney(Math.abs(status.remaining), status.currency)}</Badge>
          ) : (
            <Badge tone={status.percentUsed > 0.85 ? "warning" : "neutral"}>{formatMoney(status.remaining, status.currency)} left</Badge>
          )}
          <button onClick={remove} disabled={pending} className="text-[var(--text-muted)] hover:text-[var(--status-critical)]" aria-label="Delete budget">
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      <ProgressBar value={status.percentUsed} tone={tone} />

      <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
        <span>{status.daysRemaining} day{status.daysRemaining === 1 ? "" : "s"} remaining</span>
        <span>Avg {formatMoney(Math.round(status.avgDailySpend), status.currency)}/day</span>
      </div>

      {willExceed && (
        <p className="text-xs text-[var(--status-warning)]">
          Projected to reach {formatMoney(status.projectedSpend, status.currency)} — {formatMoney(status.projectedDifference, status.currency)} over budget.
        </p>
      )}
    </Card>
  );
}
