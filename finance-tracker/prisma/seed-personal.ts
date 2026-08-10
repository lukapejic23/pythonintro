/**
 * Personal data seed — loads a real budget/transaction history exported
 * from the user's own Numbers budget tracker, replacing the generic demo
 * data. This is intentionally a separate, opt-in script (`npm run
 * db:seed:personal`) rather than part of `prisma db seed`, so a fresh
 * clone of this repo still gets the safe, synthetic demo by default.
 *
 * Only run this against your own local database — it wipes ALL existing
 * accounts/transactions/budgets/categories/rules first, then rebuilds
 * from prisma/personal-data/transactions.json.
 */
import { db } from "@/lib/db";
import { AccountType, CategoryKind, TransactionType } from "@/generated/prisma/enums";
import { seedExchangeRatesIfNeeded, convertMinorAmount } from "@/lib/currency";
import { toMinorUnits } from "@/lib/money";
import { normalizeMerchant, normalizeDescription } from "@/lib/merchant";
import { computeDedupeHash } from "@/lib/dedupe";
import { confirmTransferMatch } from "@/lib/transfers";
import { detectRecurringSeries } from "@/lib/recurring";
import transactionRows from "./personal-data/transactions.json";

const BASE_CURRENCY = "EUR";

interface SourceRow {
  date: string; // yyyy-MM-dd
  description: string;
  amount: number; // decimal, signed (expense negative)
  category: string | null;
  type: "Income" | "Expense";
  account: string;
}

const CATEGORY_DEFS: { name: string; kind: CategoryKind }[] = [
  { name: "Rent", kind: CategoryKind.EXPENSE },
  { name: "Utilities", kind: CategoryKind.EXPENSE },
  { name: "Internet", kind: CategoryKind.EXPENSE },
  { name: "Phone", kind: CategoryKind.EXPENSE },
  { name: "Subscriptions", kind: CategoryKind.EXPENSE },
  { name: "Gym", kind: CategoryKind.EXPENSE },
  { name: "Groceries", kind: CategoryKind.EXPENSE },
  { name: "Going out", kind: CategoryKind.EXPENSE },
  { name: "Clothes", kind: CategoryKind.EXPENSE },
  { name: "Transportation", kind: CategoryKind.EXPENSE },
  { name: "Health", kind: CategoryKind.EXPENSE },
  { name: "Cosmetics", kind: CategoryKind.EXPENSE },
  { name: "Other", kind: CategoryKind.EXPENSE },
  { name: "Tabacchi", kind: CategoryKind.EXPENSE },
  { name: "Gifts", kind: CategoryKind.EXPENSE },
  { name: "NT Fee", kind: CategoryKind.EXPENSE },
  { name: "Travel", kind: CategoryKind.EXPENSE },
  { name: "Administrative", kind: CategoryKind.EXPENSE },
  { name: "Salary", kind: CategoryKind.INCOME },
  { name: "NT Balance Rewards", kind: CategoryKind.INCOME },
  { name: "Transfer", kind: CategoryKind.TRANSFER },
  { name: "Savings", kind: CategoryKind.TRANSFER },
];

interface AccountDef {
  name: string;
  institution: string;
  type: AccountType;
  currency: string;
  openingBalance: number; // decimal
}

const ACCOUNT_DEFS: AccountDef[] = [
  { name: "Intesa SanPaolo", institution: "Intesa SanPaolo", type: AccountType.CURRENT, currency: "EUR", openingBalance: 1076.09 },
  { name: "Revolut", institution: "Revolut", type: AccountType.CURRENT, currency: "EUR", openingBalance: 599.35 },
  { name: "Erste", institution: "Erste", type: AccountType.CURRENT, currency: "EUR", openingBalance: 144.38 },
  { name: "UniCredit", institution: "UniCredit", type: AccountType.CURRENT, currency: "EUR", openingBalance: 0 },
  { name: "NT Account", institution: "NT", type: AccountType.CURRENT, currency: "EUR", openingBalance: 4481.46 },
  { name: "NT Card", institution: "NT", type: AccountType.CURRENT, currency: "EUR", openingBalance: 990.0 },
  { name: "Cash", institution: "Wallet", type: AccountType.CASH, currency: "EUR", openingBalance: 604.62 },
  { name: "Cash Savings", institution: "Wallet", type: AccountType.SAVINGS, currency: "EUR", openingBalance: 5000.0 },
  { name: "Edenred", institution: "Edenred", type: AccountType.OTHER, currency: "EUR", openingBalance: 40.0 },
  { name: "Satispay", institution: "Satispay", type: AccountType.OTHER, currency: "EUR", openingBalance: 105.17 },
  { name: "Edenred Welfare", institution: "Edenred", type: AccountType.OTHER, currency: "EUR", openingBalance: 0 },
  // Secondary-currency accounts at the same institutions, tracked as
  // static balances (no per-transaction history) — demonstrates that a
  // single institution can hold accounts in more than one currency.
  { name: "Erste RSD", institution: "Erste", type: AccountType.CURRENT, currency: "RSD", openingBalance: 176.55 },
  { name: "UniCredit RSD", institution: "UniCredit", type: AccountType.CURRENT, currency: "RSD", openingBalance: 0 },
  { name: "Cash RSD", institution: "Wallet", type: AccountType.CASH, currency: "RSD", openingBalance: 1929.0 },
];

// Only categories with a nonzero budget in the source tracker's Summary sheet.
const BUDGET_DEFS: { category: string; amount: number }[] = [
  { category: "Rent", amount: 550 },
  { category: "Utilities", amount: 35 },
  { category: "Internet", amount: 11 },
  { category: "Phone", amount: 10 },
  { category: "Subscriptions", amount: 15 },
  { category: "Gym", amount: 80 },
  { category: "Groceries", amount: 250 },
  { category: "Going out", amount: 100 },
  { category: "Clothes", amount: 50 },
  { category: "Transportation", amount: 20 },
  { category: "Health", amount: 20 },
  { category: "Cosmetics", amount: 20 },
  { category: "Tabacchi", amount: 39 },
];

async function wipeExisting(): Promise<void> {
  await db.$transaction([
    db.transferMatch.deleteMany(),
    db.transaction.deleteMany(),
    db.reconciliation.deleteMany(),
    db.recurringSeries.deleteMany(),
    db.budget.deleteMany(),
    db.importBatch.deleteMany(),
    db.importProfile.deleteMany(),
    db.netWorthSnapshot.deleteMany(),
    db.account.deleteMany(),
    db.rule.deleteMany(),
    db.category.deleteMany(),
    db.tag.deleteMany(),
  ]);
}

async function main() {
  console.log("Wiping existing accounts/transactions/categories/rules...");
  await wipeExisting();

  console.log("Seeding exchange rates + settings...");
  await seedExchangeRatesIfNeeded();
  await db.settings.upsert({
    where: { id: 1 },
    create: { id: 1, baseCurrency: BASE_CURRENCY },
    update: { baseCurrency: BASE_CURRENCY, demoDataLoaded: false },
  });

  console.log("Creating categories...");
  const categoryByName = new Map<string, string>();
  for (const [i, def] of CATEGORY_DEFS.entries()) {
    const cat = await db.category.create({
      data: { name: def.name, kind: def.kind, isDefault: false, sortOrder: i },
    });
    categoryByName.set(def.name.toLowerCase(), cat.id);
  }

  console.log("Creating accounts...");
  const accountByName = new Map<string, { id: string; currency: string }>();
  for (const [i, def] of ACCOUNT_DEFS.entries()) {
    const account = await db.account.create({
      data: {
        name: def.name,
        institution: def.institution,
        type: def.type,
        currency: def.currency,
        openingBalance: toMinorUnits(def.openingBalance, def.currency),
        isDemo: false,
        sortOrder: i,
      },
    });
    accountByName.set(def.name, { id: account.id, currency: account.currency });
  }

  console.log(`Importing ${transactionRows.length} transactions...`);
  const rows = transactionRows as SourceRow[];
  const transferLegs: { id: string; accountId: string; date: Date; amount: number }[] = [];
  let imported = 0;
  let skipped = 0;

  for (const row of rows) {
    const account = accountByName.get(row.account);
    if (!account) {
      skipped += 1;
      continue;
    }

    const date = new Date(`${row.date}T09:00:00.000Z`);
    const amount = toMinorUnits(row.amount, account.currency);
    const categoryId = row.category ? (categoryByName.get(row.category.toLowerCase()) ?? null) : null;
    const isTransferLike = row.category === "Transfer" || row.category === "Savings";

    const transactionType = isTransferLike
      ? TransactionType.TRANSFER
      : row.category === "NT Fee"
        ? TransactionType.FEE
        : amount >= 0
          ? TransactionType.INCOME
          : TransactionType.EXPENSE;

    const normalizedDescription = normalizeDescription(row.description);
    const merchant = normalizeMerchant(row.description);
    const base = await convertMinorAmount(amount, account.currency, BASE_CURRENCY, date);
    const dedupeHash = computeDedupeHash({
      accountId: account.id,
      date,
      amount,
      currency: account.currency,
      normalizedDescription,
    });

    const created = await db.transaction.create({
      data: {
        accountId: account.id,
        date,
        valueDate: date,
        merchant,
        normalizedDescription,
        originalDescription: row.description || "(no description)",
        amount,
        currency: account.currency,
        originalAmount: amount,
        originalCurrency: account.currency,
        baseAmount: base.convertedMinor,
        baseCurrency: BASE_CURRENCY,
        exchangeRate: base.rate,
        transactionType,
        categoryId,
        sourceFile: "personal-budget-tracker.numbers",
        importDate: new Date(),
        dedupeHash,
        isDemo: false,
      },
    });
    imported += 1;

    if (isTransferLike) {
      transferLegs.push({ id: created.id, accountId: account.id, date, amount });
    }
  }
  console.log(`Imported ${imported} transactions (${skipped} skipped — unknown account).`);

  console.log("Matching internal transfer pairs...");
  const windowMs = 3 * 24 * 60 * 60 * 1000;
  const used = new Set<string>();
  let matched = 0;
  const outs = transferLegs.filter((t) => t.amount < 0).sort((a, b) => a.date.getTime() - b.date.getTime());
  const ins = transferLegs.filter((t) => t.amount > 0);

  for (const out of outs) {
    if (used.has(out.id)) continue;
    let best: (typeof ins)[number] | null = null;
    let bestDiff = Infinity;
    for (const inTx of ins) {
      if (used.has(inTx.id)) continue;
      if (inTx.accountId === out.accountId) continue; // same-account pseudo-transfers stay unlinked but already TRANSFER-typed
      if (inTx.amount !== -out.amount) continue;
      const diff = Math.abs(inTx.date.getTime() - out.date.getTime());
      if (diff <= windowMs && diff < bestDiff) {
        best = inTx;
        bestDiff = diff;
      }
    }
    if (best) {
      await confirmTransferMatch(out.id, best.id, "AUTOMATIC");
      used.add(out.id);
      used.add(best.id);
      matched += 1;
    }
  }
  console.log(`Matched ${matched} cross-account transfer pair(s); ${transferLegs.length - matched * 2} leg(s) left unlinked (same-account entries or unpaired).`);

  console.log("Creating budgets...");
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
  for (const b of BUDGET_DEFS) {
    const categoryId = categoryByName.get(b.category.toLowerCase());
    if (!categoryId) continue;
    await db.budget.create({
      data: {
        categoryId,
        amount: toMinorUnits(b.amount, BASE_CURRENCY),
        currency: BASE_CURRENCY,
        period: "MONTHLY",
        startDate: monthStart,
        isDemo: false,
      },
    });
  }

  console.log("Detecting recurring payments...");
  const recurringCount = await detectRecurringSeries();
  console.log(`Found ${recurringCount} recurring series.`);

  console.log("Done.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
