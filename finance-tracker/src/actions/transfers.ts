"use server";

import { db } from "@/lib/db";
import { findTransferCandidates, confirmTransferMatch, unmatchTransfer, autoMatchTransfers } from "@/lib/transfers";
import { revalidatePath } from "next/cache";

export async function getTransferCandidates() {
  const candidates = await findTransferCandidates();
  const ids = Array.from(new Set(candidates.flatMap((c) => [c.legOutId, c.legInId])));
  const transactions = await db.transaction.findMany({ where: { id: { in: ids } }, include: { account: true } });
  const byId = new Map(transactions.map((t) => [t.id, t]));

  return candidates
    .map((c) => ({ ...c, legOut: byId.get(c.legOutId)!, legIn: byId.get(c.legInId)! }))
    .filter((c) => c.legOut && c.legIn);
}

export async function matchTransfer(legOutId: string, legInId: string) {
  await confirmTransferMatch(legOutId, legInId, "MANUAL");
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
}

export async function unmatchTransferPair(transferId: string) {
  await unmatchTransfer(transferId);
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
}

export async function runAutoMatchTransfers() {
  const matched = await autoMatchTransfers();
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  return matched;
}
