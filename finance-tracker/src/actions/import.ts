"use server";

import { db } from "@/lib/db";
import { parseImportFile, headerSignature } from "@/lib/import/parse";
import { detectColumns } from "@/lib/import/detect";
import { buildCandidateTransactions } from "@/lib/import/pipeline";
import type { ColumnMapping, ParsedFile } from "@/lib/import/types";
import { computeDedupeHash } from "@/lib/dedupe";
import { convertMinorAmount } from "@/lib/currency";
import { applyRules, loadActiveRules } from "@/lib/rules";
import { ImportBatchStatus, TransactionType } from "@/generated/prisma/enums";
import { getSettings } from "@/actions/settings";
import { revalidatePath } from "next/cache";

export interface AnalyzeResultDto {
  parsed: ParsedFile;
  preview: string[][];
  mapping: ColumnMapping;
  confidence: Record<number, number>;
  headerSignature: string;
  matchedProfile: {
    id: string;
    name: string;
    institution: string;
    columnMapping: ColumnMapping;
    dateFormat: string | null;
    decimalFormat: string;
    accountId: string | null;
  } | null;
}

export async function analyzeImportFile(formData: FormData): Promise<AnalyzeResultDto> {
  const file = formData.get("file") as File | null;
  if (!file) throw new Error("No file provided");

  const buffer = Buffer.from(await file.arrayBuffer());
  const parsed = parseImportFile(file.name, buffer);
  const detection = detectColumns(parsed.headers, parsed.rows.slice(0, 30));
  const signature = headerSignature(parsed.headers);

  const profile = await db.importProfile.findFirst({ where: { headerSignature: signature } });

  return {
    parsed,
    preview: parsed.rows.slice(0, 20),
    mapping: detection.mapping,
    confidence: detection.confidence,
    headerSignature: signature,
    matchedProfile: profile
      ? {
          id: profile.id,
          name: profile.name,
          institution: profile.institution,
          columnMapping: JSON.parse(profile.columnMapping),
          dateFormat: profile.dateFormat,
          decimalFormat: profile.decimalFormat,
          accountId: profile.accountId,
        }
      : null,
  };
}

export interface DuplicateCheckRow {
  row: number;
  isDuplicate: boolean;
  matchedTransactionId: string | null;
  reason: string | null;
}

export async function checkDuplicates(
  accountId: string,
  parsed: ParsedFile,
  mapping: ColumnMapping,
  accountCurrency: string,
): Promise<{ duplicates: DuplicateCheckRow[]; errors: { row: number; reason: string }[]; validCount: number }> {
  const { candidates, errors } = buildCandidateTransactions(parsed, mapping, accountCurrency);

  const existing = await db.transaction.findMany({
    where: { accountId },
    select: { id: true, dedupeHash: true, externalId: true, date: true, amount: true, currency: true },
  });
  const hashSet = new Map(existing.map((e) => [e.dedupeHash, e.id]));
  const externalIdSet = new Map(existing.filter((e) => e.externalId).map((e) => [e.externalId as string, e.id]));

  const duplicates: DuplicateCheckRow[] = candidates.map((c) => {
    const hash = computeDedupeHash({
      accountId,
      date: c.date,
      amount: c.amount,
      currency: c.currency,
      normalizedDescription: c.normalizedDescription,
    });

    if (c.externalId && externalIdSet.has(c.externalId)) {
      return { row: c.row, isDuplicate: true, matchedTransactionId: externalIdSet.get(c.externalId)!, reason: "Matching reference ID" };
    }
    if (hashSet.has(hash)) {
      return { row: c.row, isDuplicate: true, matchedTransactionId: hashSet.get(hash)!, reason: "Same date, amount, and description" };
    }

    const near = existing.find(
      (e) =>
        e.currency === c.currency &&
        e.amount === c.amount &&
        Math.abs(e.date.getTime() - c.date.getTime()) <= 86400000,
    );
    if (near) {
      return { row: c.row, isDuplicate: true, matchedTransactionId: near.id, reason: "Same amount within 1 day" };
    }

    return { row: c.row, isDuplicate: false, matchedTransactionId: null, reason: null };
  });

  return { duplicates, errors, validCount: candidates.length };
}

export interface CommitImportInput {
  filename: string;
  accountId: string;
  parsed: ParsedFile;
  mapping: ColumnMapping;
  skipRows: number[]; // rows to exclude (duplicates user chose to skip, or invalid rows)
}

export interface CommitImportResult {
  batchId: string;
  totalRows: number;
  imported: number;
  duplicatesSkipped: number;
  errorCount: number;
  errors: { row: number; reason: string }[];
}

export async function commitImport(input: CommitImportInput): Promise<CommitImportResult> {
  const account = await db.account.findUniqueOrThrow({ where: { id: input.accountId } });
  const settings = await getSettings();
  const { candidates, errors } = buildCandidateTransactions(input.parsed, input.mapping, account.currency);
  const rules = await loadActiveRules();

  // If the source file already assigns a category per row (e.g. an export
  // from another budgeting tool), honor it directly rather than re-guessing
  // via rules — but only when it matches one of this app's existing
  // category names, so an arbitrary import file can't silently spawn junk
  // categories outside of Settings.
  const allCategories = await db.category.findMany({ select: { id: true, name: true } });
  const categoryByName = new Map(allCategories.map((c) => [c.name.trim().toLowerCase(), c.id]));

  const skip = new Set(input.skipRows);
  const toImport = candidates.filter((c) => !skip.has(c.row));

  const batch = await db.importBatch.create({
    data: {
      filename: input.filename,
      accountId: input.accountId,
      status: ImportBatchStatus.PENDING,
      rowCount: input.parsed.rows.length,
    },
  });

  let imported = 0;

  for (const c of toImport) {
    let amount = c.amount;
    let currency = c.currency;

    if (currency !== account.currency) {
      const converted = await convertMinorAmount(c.amount, c.currency, account.currency, c.date);
      amount = converted.convertedMinor;
      currency = account.currency;
    }

    const dedupeHash = computeDedupeHash({
      accountId: input.accountId,
      date: c.date,
      amount,
      currency,
      normalizedDescription: c.normalizedDescription,
    });

    const ruleMatch = applyRules(rules, {
      originalDescription: c.originalDescription,
      normalizedDescription: c.normalizedDescription,
      merchant: c.merchant,
      amount,
      currency,
      accountId: input.accountId,
    });

    const base = await convertMinorAmount(amount, currency, settings.baseCurrency, c.date);
    const transactionType = amount >= 0 ? TransactionType.INCOME : TransactionType.EXPENSE;

    const categoryFromFile = c.categoryName ? categoryByName.get(c.categoryName.trim().toLowerCase()) : undefined;

    await db.transaction.create({
      data: {
        accountId: input.accountId,
        date: c.date,
        valueDate: c.valueDate,
        merchant: ruleMatch.merchant ?? c.merchant,
        normalizedDescription: c.normalizedDescription,
        originalDescription: c.originalDescription,
        amount,
        currency,
        originalAmount: c.amount,
        originalCurrency: c.currency,
        baseAmount: base.convertedMinor,
        baseCurrency: settings.baseCurrency,
        exchangeRate: base.rate,
        transactionType,
        categoryId: categoryFromFile ?? ruleMatch.categoryId,
        sourceFile: input.filename,
        importDate: new Date(),
        importBatchId: batch.id,
        externalId: c.externalId,
        dedupeHash,
      },
    });
    imported += 1;
  }

  await db.importBatch.update({
    where: { id: batch.id },
    data: {
      status: ImportBatchStatus.COMPLETED,
      importedCount: imported,
      duplicateCount: skip.size,
      errorCount: errors.length,
      errors: JSON.stringify(errors),
    },
  });

  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  revalidatePath("/import");

  return {
    batchId: batch.id,
    totalRows: input.parsed.rows.length,
    imported,
    duplicatesSkipped: skip.size,
    errorCount: errors.length,
    errors,
  };
}

export async function saveImportProfile(input: {
  name: string;
  institution: string;
  headerSignature: string;
  columnMapping: ColumnMapping;
  dateFormat?: string;
  decimalFormat: string;
  accountId?: string;
}) {
  const profile = await db.importProfile.create({
    data: {
      name: input.name,
      institution: input.institution,
      headerSignature: input.headerSignature,
      columnMapping: JSON.stringify(input.columnMapping),
      dateFormat: input.dateFormat ?? null,
      decimalFormat: input.decimalFormat,
      accountId: input.accountId ?? null,
    },
  });
  revalidatePath("/import/profiles");
  return profile;
}

export async function listImportProfiles() {
  const profiles = await db.importProfile.findMany({ include: { account: true }, orderBy: { createdAt: "desc" } });
  return profiles.map((p) => ({ ...p, columnMapping: JSON.parse(p.columnMapping) as ColumnMapping }));
}

export async function deleteImportProfile(id: string) {
  await db.importProfile.delete({ where: { id } });
  revalidatePath("/import/profiles");
}

export async function listImportBatches() {
  return db.importBatch.findMany({ include: { account: true }, orderBy: { importedAt: "desc" }, take: 30 });
}
