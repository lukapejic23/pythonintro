"use server";

import { db } from "@/lib/db";
import { AccountType } from "@/generated/prisma/enums";
import { toMinorUnits } from "@/lib/money";
import { revalidatePath } from "next/cache";

function maskAccountNumber(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const clean = trimmed.replace(/\s+/g, "");
  if (clean.length <= 4) return "••••" + clean;
  return "••••" + clean.slice(-4);
}

export interface CreateAccountInput {
  name: string;
  institution: string;
  type: AccountType;
  currency: string;
  openingBalance: number; // decimal
  accountNumber?: string;
  color?: string;
}

export async function createAccount(input: CreateAccountInput) {
  const account = await db.account.create({
    data: {
      name: input.name.trim(),
      institution: input.institution.trim(),
      type: input.type,
      currency: input.currency.toUpperCase(),
      openingBalance: toMinorUnits(input.openingBalance, input.currency),
      accountNumberMasked: input.accountNumber ? maskAccountNumber(input.accountNumber) : null,
      color: input.color ?? null,
    },
  });
  revalidatePath("/accounts");
  revalidatePath("/dashboard");
  return account;
}

export interface UpdateAccountInput {
  id: string;
  name?: string;
  institution?: string;
  type?: AccountType;
  openingBalance?: number;
  accountNumber?: string;
  isActive?: boolean;
  color?: string;
}

export async function updateAccount(input: UpdateAccountInput) {
  const existing = await db.account.findUniqueOrThrow({ where: { id: input.id } });
  const account = await db.account.update({
    where: { id: input.id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.institution !== undefined ? { institution: input.institution.trim() } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.openingBalance !== undefined
        ? { openingBalance: toMinorUnits(input.openingBalance, existing.currency) }
        : {}),
      ...(input.accountNumber !== undefined ? { accountNumberMasked: maskAccountNumber(input.accountNumber) } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
    },
  });
  revalidatePath("/accounts");
  revalidatePath("/dashboard");
  return account;
}

export async function deleteAccount(id: string) {
  await db.account.delete({ where: { id } });
  revalidatePath("/accounts");
  revalidatePath("/dashboard");
}

export async function listAccounts() {
  return db.account.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
}
