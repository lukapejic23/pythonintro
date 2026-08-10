import { db } from "@/lib/db";
import { TransactionType } from "@/generated/prisma/enums";
import { getExchangeRate } from "@/lib/currency";
import { randomUUID } from "crypto";

export interface TransferCandidate {
  legOutId: string;
  legInId: string;
  confidence: number;
  reason: string;
}

const DEFAULT_WINDOW_DAYS = 3;
const AMOUNT_TOLERANCE = 0.01; // 1% tolerance after currency conversion, to absorb FX rounding

/**
 * Internal-transfer & credit-card-payment matching.
 *
 * Both "moving €500 between my own accounts" and "paying off my Amex from
 * my checking account" look identical from a single account's point of
 * view: one leg is money out of account A, the other is money in to
 * account B, close in time and roughly equal in (converted) amount. We
 * detect both the same way — the distinction between "transfer" and
 * "credit card payment" is just which account types are involved, and
 * either way the pair must be excluded from spending totals.
 */
export async function findTransferCandidates(windowDays = DEFAULT_WINDOW_DAYS): Promise<TransferCandidate[]> {
  const unmatched = await db.transaction.findMany({
    where: { transferId: null },
    select: {
      id: true, accountId: true, date: true, amount: true, currency: true,
      normalizedDescription: true, originalDescription: true,
    },
    orderBy: { date: "asc" },
  });

  const outs = unmatched.filter((t) => t.amount < 0);
  const ins = unmatched.filter((t) => t.amount > 0);

  const candidates: TransferCandidate[] = [];
  const usedIns = new Set<string>();

  for (const out of outs) {
    let best: { inTx: (typeof ins)[number]; confidence: number; reason: string } | null = null;

    for (const inTx of ins) {
      if (usedIns.has(inTx.id)) continue;
      if (inTx.accountId === out.accountId) continue;

      const dayDiff = Math.abs(
        (inTx.date.getTime() - out.date.getTime()) / (1000 * 60 * 60 * 24),
      );
      if (dayDiff > windowDays) continue;

      let outAmountInInCurrency = Math.abs(out.amount);
      if (out.currency !== inTx.currency) {
        const rate = await getExchangeRate(out.currency, inTx.currency, out.date);
        outAmountInInCurrency = Math.round(Math.abs(out.amount) * rate);
      }
      const inAmount = inTx.amount;
      const diff = Math.abs(outAmountInInCurrency - inAmount) / Math.max(inAmount, 1);
      if (diff > AMOUNT_TOLERANCE * 5) continue; // hard cutoff at 5%

      let confidence = 1 - Math.min(diff / AMOUNT_TOLERANCE, 1) * 0.4;
      confidence -= (dayDiff / windowDays) * 0.2;

      const outDesc = (out.normalizedDescription ?? out.originalDescription).toLowerCase();
      const inDesc = (inTx.normalizedDescription ?? inTx.originalDescription).toLowerCase();
      if (diff <= AMOUNT_TOLERANCE && dayDiff <= 1) confidence = Math.max(confidence, 0.9);
      if (outDesc.includes("transfer") || inDesc.includes("transfer") || outDesc.includes("payment") || inDesc.includes("payment")) {
        confidence = Math.min(1, confidence + 0.05);
      }

      confidence = Math.max(0, Math.min(1, confidence));

      if (!best || confidence > best.confidence) {
        best = {
          inTx,
          confidence,
          reason: diff <= AMOUNT_TOLERANCE && dayDiff <= 1
            ? "Matching amount and date"
            : "Similar amount within date window",
        };
      }
    }

    if (best && best.confidence >= 0.5) {
      candidates.push({ legOutId: out.id, legInId: best.inTx.id, confidence: best.confidence, reason: best.reason });
      usedIns.add(best.inTx.id);
    }
  }

  return candidates.sort((a, b) => b.confidence - a.confidence);
}

async function transferCategoryId(): Promise<string | null> {
  const cat = await db.category.findFirst({ where: { name: "Account transfer" } });
  return cat?.id ?? null;
}

export async function confirmTransferMatch(
  legOutId: string,
  legInId: string,
  matchType: "AUTOMATIC" | "MANUAL",
  confidence?: number,
): Promise<void> {
  const transferId = randomUUID();
  const defaultCategoryId = await transferCategoryId();

  // Don't clobber a category the row already has (e.g. imported directly
  // from a source file, or a user-defined category like "Savings") if it's
  // already a TRANSFER-kind category — only fall back to the generic
  // "Account transfer" default when the leg has no transfer-appropriate
  // category of its own.
  const [legOut, legIn] = await Promise.all([
    db.transaction.findUniqueOrThrow({ where: { id: legOutId }, include: { category: true } }),
    db.transaction.findUniqueOrThrow({ where: { id: legInId }, include: { category: true } }),
  ]);
  const categoryFor = (leg: typeof legOut) => (leg.category?.kind === "TRANSFER" ? leg.categoryId : defaultCategoryId);

  await db.$transaction([
    db.transaction.update({
      where: { id: legOutId },
      data: { transferId, transactionType: TransactionType.TRANSFER, categoryId: categoryFor(legOut) },
    }),
    db.transaction.update({
      where: { id: legInId },
      data: { transferId, transactionType: TransactionType.TRANSFER, categoryId: categoryFor(legIn) },
    }),
    db.transferMatch.create({
      data: { transferId, legOutId, legInId, matchType, confidence: confidence ?? null },
    }),
  ]);
}

export async function unmatchTransfer(transferId: string): Promise<void> {
  const match = await db.transferMatch.findUnique({ where: { transferId } });
  if (!match) return;
  await db.$transaction([
    db.transaction.update({
      where: { id: match.legOutId },
      data: { transferId: null, transactionType: TransactionType.EXPENSE, categoryId: null },
    }),
    db.transaction.update({
      where: { id: match.legInId },
      data: { transferId: null, transactionType: TransactionType.INCOME, categoryId: null },
    }),
    db.transferMatch.delete({ where: { transferId } }),
  ]);
}

/** Auto-confirm only high-confidence matches; leave the rest for manual review. */
export async function autoMatchTransfers(windowDays = DEFAULT_WINDOW_DAYS, threshold = 0.85): Promise<number> {
  const candidates = await findTransferCandidates(windowDays);
  let matched = 0;
  for (const c of candidates) {
    if (c.confidence >= threshold) {
      await confirmTransferMatch(c.legOutId, c.legInId, "AUTOMATIC", c.confidence);
      matched += 1;
    }
  }
  return matched;
}
