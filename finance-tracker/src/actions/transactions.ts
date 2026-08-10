"use server";

import { db } from "@/lib/db";
import { TransactionType, ReconciliationStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { normalizeMerchant } from "@/lib/merchant";
import { convertMinorAmount } from "@/lib/currency";
import { toMinorUnits } from "@/lib/money";
import { getSettings } from "@/actions/settings";
import { revalidatePath } from "next/cache";

export interface TransactionFilters {
  search?: string;
  accountId?: string;
  currency?: string;
  categoryId?: string;
  merchant?: string;
  dateFrom?: string;
  dateTo?: string;
  amountMin?: number;
  amountMax?: number;
  transactionType?: TransactionType;
  tagId?: string;
  isTransfer?: boolean;
  isRecurring?: boolean;
  reconciliationStatus?: ReconciliationStatus;
}

export async function listTransactions(filters: TransactionFilters, page = 1, pageSize = 50) {
  const where: Prisma.TransactionWhereInput = {};

  if (filters.search) {
    where.OR = [
      { merchant: { contains: filters.search } },
      { originalDescription: { contains: filters.search } },
      { normalizedDescription: { contains: filters.search } },
      { notes: { contains: filters.search } },
      { id: { contains: filters.search } },
      { category: { name: { contains: filters.search } } },
    ];
  }
  if (filters.accountId) where.accountId = filters.accountId;
  if (filters.currency) where.currency = filters.currency;
  if (filters.categoryId) where.categoryId = filters.categoryId;
  if (filters.merchant) where.merchant = { contains: filters.merchant };
  if (filters.dateFrom || filters.dateTo) {
    where.date = {
      ...(filters.dateFrom ? { gte: new Date(filters.dateFrom) } : {}),
      ...(filters.dateTo ? { lte: new Date(filters.dateTo) } : {}),
    };
  }
  if (filters.amountMin !== undefined || filters.amountMax !== undefined) {
    where.amount = {
      ...(filters.amountMin !== undefined ? { gte: filters.amountMin } : {}),
      ...(filters.amountMax !== undefined ? { lte: filters.amountMax } : {}),
    };
  }
  if (filters.transactionType) where.transactionType = filters.transactionType;
  if (filters.tagId) where.tags = { some: { id: filters.tagId } };
  if (filters.isTransfer !== undefined) {
    where.transactionType = filters.isTransfer ? TransactionType.TRANSFER : { not: TransactionType.TRANSFER };
  }
  if (filters.isRecurring !== undefined) {
    where.recurringSeriesId = filters.isRecurring ? { not: null } : null;
  }
  if (filters.reconciliationStatus) where.reconciliationStatus = filters.reconciliationStatus;

  const [items, total] = await Promise.all([
    db.transaction.findMany({
      where,
      include: { account: true, category: { include: { parent: true } }, tags: true },
      orderBy: { date: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.transaction.count({ where }),
  ]);

  return { items, total, page, pageSize };
}

export async function getTransaction(id: string) {
  return db.transaction.findUniqueOrThrow({
    where: { id },
    include: { account: true, category: { include: { parent: true } }, tags: true, importBatch: true },
  });
}

export interface UpdateTransactionInput {
  id: string;
  merchant?: string;
  categoryId?: string | null;
  notes?: string;
  transactionType?: TransactionType;
  date?: string;
  amount?: number; // decimal, in transaction's currency
  tagNames?: string[];
  reconciliationStatus?: ReconciliationStatus;
}

export async function updateTransaction(input: UpdateTransactionInput) {
  const existing = await db.transaction.findUniqueOrThrow({ where: { id: input.id } });
  const settings = await getSettings();

  let amountData: { amount: number; baseAmount: number; exchangeRate: number } | undefined;
  const date = input.date ? new Date(input.date) : existing.date;

  if (input.amount !== undefined) {
    const amount = toMinorUnits(input.amount, existing.currency);
    const base = await convertMinorAmount(amount, existing.currency, settings.baseCurrency, date);
    amountData = { amount, baseAmount: base.convertedMinor, exchangeRate: base.rate };
  } else if (input.date !== undefined) {
    const base = await convertMinorAmount(existing.amount, existing.currency, settings.baseCurrency, date);
    amountData = { amount: existing.amount, baseAmount: base.convertedMinor, exchangeRate: base.rate };
  }

  let tagsUpdate: Prisma.TransactionUpdateInput["tags"] | undefined;
  if (input.tagNames) {
    const tags = await Promise.all(
      input.tagNames.map((name) =>
        db.tag.upsert({ where: { name }, create: { name }, update: {} }),
      ),
    );
    tagsUpdate = { set: tags.map((t) => ({ id: t.id })) };
  }

  const transaction = await db.transaction.update({
    where: { id: input.id },
    data: {
      ...(input.merchant !== undefined ? { merchant: normalizeMerchant(input.merchant) } : {}),
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.transactionType !== undefined ? { transactionType: input.transactionType } : {}),
      ...(input.date !== undefined ? { date } : {}),
      ...(input.reconciliationStatus !== undefined ? { reconciliationStatus: input.reconciliationStatus } : {}),
      ...(amountData ?? {}),
      ...(tagsUpdate ? { tags: tagsUpdate } : {}),
    },
  });

  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  return transaction;
}

export async function deleteTransaction(id: string) {
  await db.transaction.delete({ where: { id } });
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
}

export async function listTags() {
  return db.tag.findMany({ orderBy: { name: "asc" } });
}
