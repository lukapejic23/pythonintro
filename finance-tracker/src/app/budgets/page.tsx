export const dynamic = "force-dynamic";

import { getBudgetStatusList } from "@/actions/budgets";
import { listCategoriesFlat } from "@/actions/categories";
import { getSettings } from "@/actions/settings";
import { BudgetFormModal } from "@/components/budgets/budget-form-modal";
import { BudgetCard } from "@/components/budgets/budget-card";
import { EmptyState } from "@/components/ui/primitives";
import { PiggyBank } from "lucide-react";

export default async function BudgetsPage() {
  const [statuses, categories, settings] = await Promise.all([
    getBudgetStatusList(),
    listCategoriesFlat(),
    getSettings(),
  ]);

  const expenseCategories = categories
    .filter((c) => c.kind === "EXPENSE")
    .map((c) => ({
      id: c.id,
      name: c.parentId ? `${categories.find((p) => p.id === c.parentId)?.name ?? ""} · ${c.name}` : c.name,
    }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Budgets</h1>
          <p className="text-sm text-[var(--text-muted)]">Track spending against monthly, weekly, or annual limits.</p>
        </div>
        <BudgetFormModal categories={expenseCategories} baseCurrency={settings.baseCurrency} />
      </div>

      {statuses.length === 0 ? (
        <EmptyState
          icon={<PiggyBank size={28} />}
          title="No budgets yet"
          description="Create a budget for a category to start tracking utilization and forecasts."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {statuses.map((s) => (
            <BudgetCard key={s.id} status={s} />
          ))}
        </div>
      )}
    </div>
  );
}
