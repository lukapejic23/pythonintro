import { db } from "@/lib/db";
import { RuleField, RuleOperator } from "@/generated/prisma/enums";
import { fromMinorUnits } from "@/lib/money";
import { normalizeMerchant } from "@/lib/merchant";

export interface RuleInput {
  id: string;
  field: RuleField;
  operator: RuleOperator;
  value: string;
  categoryId: string | null;
  merchantOverride: string | null;
  priority: number;
  active: boolean;
}

export interface MatchableTransaction {
  originalDescription: string;
  normalizedDescription: string | null;
  merchant: string | null;
  amount: number; // minor units
  currency: string;
  accountId: string;
}

function fieldValue(rule: RuleInput, t: MatchableTransaction): string | number {
  switch (rule.field) {
    case RuleField.DESCRIPTION:
      return `${t.originalDescription} ${t.normalizedDescription ?? ""}`.toLowerCase();
    case RuleField.MERCHANT:
      return (t.merchant ?? "").toLowerCase();
    case RuleField.AMOUNT:
      return fromMinorUnits(Math.abs(t.amount), t.currency);
    case RuleField.ACCOUNT:
      return t.accountId;
    default:
      return "";
  }
}

export function ruleMatches(rule: RuleInput, t: MatchableTransaction): boolean {
  const fv = fieldValue(rule, t);

  switch (rule.operator) {
    case RuleOperator.CONTAINS:
      return typeof fv === "string" && fv.includes(rule.value.toLowerCase());
    case RuleOperator.EQUALS:
      return typeof fv === "string"
        ? fv === rule.value.toLowerCase()
        : fv === Number(rule.value);
    case RuleOperator.STARTS_WITH:
      return typeof fv === "string" && fv.startsWith(rule.value.toLowerCase());
    case RuleOperator.ENDS_WITH:
      return typeof fv === "string" && fv.endsWith(rule.value.toLowerCase());
    case RuleOperator.REGEX:
      try {
        return typeof fv === "string" && new RegExp(rule.value, "i").test(fv);
      } catch {
        return false;
      }
    case RuleOperator.AMOUNT_GT:
      return typeof fv === "number" && fv > Number(rule.value);
    case RuleOperator.AMOUNT_LT:
      return typeof fv === "number" && fv < Number(rule.value);
    case RuleOperator.AMOUNT_BETWEEN: {
      if (typeof fv !== "number") return false;
      const [min, max] = rule.value.split(",").map(Number);
      return fv >= min && fv <= max;
    }
    default:
      return false;
  }
}

/** Find the highest-priority active rule that matches, if any. */
export function findMatchingRule(rules: RuleInput[], t: MatchableTransaction): RuleInput | null {
  const active = rules.filter((r) => r.active).sort((a, b) => b.priority - a.priority);
  for (const rule of active) {
    if (ruleMatches(rule, t)) return rule;
  }
  return null;
}

export async function loadActiveRules(): Promise<RuleInput[]> {
  const rules = await db.rule.findMany({ where: { active: true }, orderBy: { priority: "desc" } });
  return rules as unknown as RuleInput[];
}

/** Apply the rule set to a single transaction's category/merchant fields (mutates the object, does not write to DB). */
export function applyRules(
  rules: RuleInput[],
  t: MatchableTransaction,
): { categoryId: string | null; merchant: string | null } {
  const match = findMatchingRule(rules, t);
  if (!match) return { categoryId: null, merchant: null };
  return {
    categoryId: match.categoryId,
    merchant: match.merchantOverride ? normalizeMerchant(match.merchantOverride) : null,
  };
}

/** Create a rule from an example transaction ("always categorize X as Y"). */
export async function createRuleFromTransaction(params: {
  transactionId: string;
  categoryId: string;
  matchOn: "merchant" | "description";
  merchantOverride?: string;
}): Promise<void> {
  const t = await db.transaction.findUniqueOrThrow({ where: { id: params.transactionId } });
  const value = params.matchOn === "merchant" ? (t.merchant ?? t.normalizedDescription ?? t.originalDescription) : t.normalizedDescription ?? t.originalDescription;

  const maxPriority = await db.rule.aggregate({ _max: { priority: true } });

  await db.rule.create({
    data: {
      field: params.matchOn === "merchant" ? RuleField.MERCHANT : RuleField.DESCRIPTION,
      operator: RuleOperator.CONTAINS,
      value: value.toLowerCase(),
      categoryId: params.categoryId,
      merchantOverride: params.merchantOverride ?? null,
      priority: (maxPriority._max.priority ?? 0) + 1,
      active: true,
    },
  });
}

/** Re-run all active rules against existing transactions (e.g. after editing a rule). */
export async function reapplyRulesToAllTransactions(): Promise<number> {
  const rules = await loadActiveRules();
  if (!rules.length) return 0;

  const transactions = await db.transaction.findMany({
    select: {
      id: true, originalDescription: true, normalizedDescription: true,
      merchant: true, amount: true, currency: true, accountId: true, categoryId: true,
    },
  });

  let updated = 0;
  for (const t of transactions) {
    const result = applyRules(rules, t);
    if (result.categoryId && result.categoryId !== t.categoryId) {
      await db.transaction.update({
        where: { id: t.id },
        data: {
          categoryId: result.categoryId,
          ...(result.merchant ? { merchant: result.merchant } : {}),
        },
      });
      updated += 1;
    }
  }
  return updated;
}
