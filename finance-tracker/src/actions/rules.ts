"use server";

import { db } from "@/lib/db";
import { RuleField, RuleOperator } from "@/generated/prisma/enums";
import { reapplyRulesToAllTransactions, createRuleFromTransaction as createRuleFromTx } from "@/lib/rules";
import { revalidatePath } from "next/cache";

export async function listRules() {
  return db.rule.findMany({ include: { category: true }, orderBy: { priority: "desc" } });
}

export async function createRule(input: {
  field: RuleField;
  operator: RuleOperator;
  value: string;
  categoryId: string;
  merchantOverride?: string;
  priority?: number;
}) {
  const maxPriority = await db.rule.aggregate({ _max: { priority: true } });
  const rule = await db.rule.create({
    data: {
      field: input.field,
      operator: input.operator,
      value: input.value,
      categoryId: input.categoryId,
      merchantOverride: input.merchantOverride ?? null,
      priority: input.priority ?? (maxPriority._max.priority ?? 0) + 1,
    },
  });
  revalidatePath("/settings");
  return rule;
}

export async function updateRule(input: {
  id: string;
  field?: RuleField;
  operator?: RuleOperator;
  value?: string;
  categoryId?: string;
  merchantOverride?: string | null;
  priority?: number;
  active?: boolean;
}) {
  const rule = await db.rule.update({
    where: { id: input.id },
    data: {
      ...(input.field !== undefined ? { field: input.field } : {}),
      ...(input.operator !== undefined ? { operator: input.operator } : {}),
      ...(input.value !== undefined ? { value: input.value } : {}),
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.merchantOverride !== undefined ? { merchantOverride: input.merchantOverride } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.active !== undefined ? { active: input.active } : {}),
    },
  });
  revalidatePath("/settings");
  return rule;
}

export async function deleteRule(id: string) {
  await db.rule.delete({ where: { id } });
  revalidatePath("/settings");
}

export async function reapplyRules() {
  const count = await reapplyRulesToAllTransactions();
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  return count;
}

export async function createRuleFromTransaction(input: {
  transactionId: string;
  categoryId: string;
  matchOn: "merchant" | "description";
  merchantOverride?: string;
}) {
  await createRuleFromTx(input);
  revalidatePath("/settings");
  revalidatePath("/transactions");
}
