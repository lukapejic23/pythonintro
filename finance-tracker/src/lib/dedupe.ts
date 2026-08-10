import { createHash } from "crypto";

export interface DedupeFingerprint {
  accountId: string;
  date: Date;
  amount: number; // minor units
  currency: string;
  normalizedDescription: string;
}

/**
 * A stable fingerprint used to spot likely-duplicate transactions, whether
 * from the same file imported twice, overlapping export date ranges, or a
 * transaction entered once by import and once by hand. Matching this hash
 * is a *candidate* signal — the importer still surfaces matches for review
 * rather than silently dropping rows, since two genuinely different
 * transactions (e.g. two identical coffee purchases the same day) can
 * collide.
 */
export function computeDedupeHash(fp: DedupeFingerprint): string {
  const day = fp.date.toISOString().slice(0, 10);
  const desc = fp.normalizedDescription.trim().toLowerCase().replace(/\s+/g, " ");
  const raw = [fp.accountId, day, fp.amount, fp.currency.toUpperCase(), desc].join("|");
  return createHash("sha256").update(raw).digest("hex");
}
