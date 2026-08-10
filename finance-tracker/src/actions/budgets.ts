"use server";

import { db } from "@/lib/db";
import { BudgetPeriod } from "@/generated/prisma/enums";
import { toMinorUnits } from "@/lib/money";
import { getBudgetStatuses } from "@/lib/budgets";
import { revalidatePath } from "next/cache";

export async function listBudgets() {
  return db.budget.findMany({ include: { category: true }, orderBy: { createdAt: "asc" } });
}

export async function getBudgetStatusList() {
  return getBudgetStatuses();
}

export interface CreateBudgetInput {
  categoryId?: string | null;
  name?: string;
  amount: number;
  currency: string;
  period: BudgetPeriod;
  startDate: string;
  endDate?: string;
}

export async function createBudget(input: CreateBudgetInput) {
  const budget = await db.budget.create({
    data: {
      categoryId: input.categoryId ?? null,
      name: input.name ?? null,
      amount: toMinorUnits(input.amount, input.currency),
      currency: input.currency.toUpperCase(),
      period: input.period,
      startDate: new Date(input.startDate),
      endDate: input.endDate ? new Date(input.endDate) : null,
    },
  });
  revalidatePath("/budgets");
  return budget;
}

export async function updateBudget(input: { id: string; amount?: number; period?: BudgetPeriod }) {
  const existing = await db.budget.findUniqueOrThrow({ where: { id: input.id } });
  const budget = await db.budget.update({
    where: { id: input.id },
    data: {
      ...(input.amount !== undefined ? { amount: toMinorUnits(input.amount, existing.currency) } : {}),
      ...(input.period !== undefined ? { period: input.period } : {}),
    },
  });
  revalidatePath("/budgets");
  return budget;
}

export async function deleteBudget(id: string) {
  await db.budget.delete({ where: { id } });
  revalidatePath("/budgets");
}
