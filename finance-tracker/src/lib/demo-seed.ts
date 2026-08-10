import { db } from "@/lib/db";
import { AccountType, RuleField, RuleOperator, TransactionType } from "@/generated/prisma/enums";
import { seedDefaultCategoriesIfNeeded } from "@/lib/categories";
import { seedExchangeRatesIfNeeded, convertMinorAmount } from "@/lib/currency";
import { toMinorUnits } from "@/lib/money";
import { normalizeMerchant, normalizeDescription } from "@/lib/merchant";
import { computeDedupeHash } from "@/lib/dedupe";
import { detectRecurringSeries } from "@/lib/recurring";
import { autoMatchTransfers } from "@/lib/transfers";
import { reapplyRulesToAllTransactions } from "@/lib/rules";

const BASE_CURRENCY = "EUR";

function daysAgo(n: number): Date {
  const d = new Date();
  d.setUTCHours(9, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - n);
  return d;
}

function monthsAgoOnDay(monthsBack: number, dayOfMonth: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsBack, dayOfMonth, 9, 0, 0));
}

async function categoryId(name: string): Promise<string> {
  const cat = await db.category.findFirstOrThrow({ where: { name } });
  return cat.id;
}

interface TxSeed {
  accountId: string;
  date: Date;
  description: string;
  amount: number; // decimal, signed
  currency: string;
  categoryName?: string;
  transactionType: TransactionType;
  externalId?: string;
}

async function insertTransaction(t: TxSeed) {
  const amountMinor = toMinorUnits(t.amount, t.currency);
  const normalizedDescription = normalizeDescription(t.description);
  const merchant = normalizeMerchant(t.description);
  const base = await convertMinorAmount(amountMinor, t.currency, BASE_CURRENCY, t.date);
  const dedupeHash = computeDedupeHash({
    accountId: t.accountId,
    date: t.date,
    amount: amountMinor,
    currency: t.currency,
    normalizedDescription,
  });

  const categoryIdVal = t.categoryName ? await categoryId(t.categoryName) : null;

  await db.transaction.create({
    data: {
      accountId: t.accountId,
      date: t.date,
      valueDate: t.date,
      merchant,
      normalizedDescription,
      originalDescription: t.description,
      amount: amountMinor,
      currency: t.currency,
      originalAmount: amountMinor,
      originalCurrency: t.currency,
      baseAmount: base.convertedMinor,
      baseCurrency: BASE_CURRENCY,
      exchangeRate: base.rate,
      transactionType: t.transactionType,
      categoryId: categoryIdVal,
      sourceFile: "demo-data",
      importDate: new Date(),
      externalId: t.externalId ?? null,
      dedupeHash,
      reconciliationStatus: "UNRECONCILED",
      isDemo: true,
    },
  });
}

/** Idempotent: seeds categories/rates/default rules if missing, and demo accounts/transactions only if none exist yet. */
export async function seedDemoData(): Promise<void> {
  await seedDefaultCategoriesIfNeeded();
  await seedExchangeRatesIfNeeded();
  await db.settings.upsert({ where: { id: 1 }, create: { id: 1, baseCurrency: BASE_CURRENCY }, update: {} });

  const defaultRules: { keyword: string; category: string; merchant?: string }[] = [
    { keyword: "uber", category: "Taxi", merchant: "Uber" },
    { keyword: "netflix", category: "Streaming", merchant: "Netflix" },
    { keyword: "spotify", category: "Streaming", merchant: "Spotify" },
    { keyword: "carrefour", category: "Groceries", merchant: "Carrefour" },
    { keyword: "ryanair", category: "Flights", merchant: "Ryanair" },
    { keyword: "mcdonald", category: "Restaurants", merchant: "McDonald's" },
    { keyword: "amazon", category: "Other", merchant: "Amazon" },
  ];
  for (const [i, r] of defaultRules.entries()) {
    const exists = await db.rule.findFirst({ where: { value: r.keyword } });
    if (exists) continue;
    await db.rule.create({
      data: {
        field: RuleField.DESCRIPTION,
        operator: RuleOperator.CONTAINS,
        value: r.keyword,
        categoryId: await categoryId(r.category),
        merchantOverride: r.merchant ?? null,
        priority: 100 - i,
        active: true,
      },
    });
  }

  const existingDemoAccounts = await db.account.count({ where: { isDemo: true } });
  if (existingDemoAccounts > 0) return;

  const intesa = await db.account.create({
    data: {
      name: "Current Account", institution: "Intesa Sanpaolo", type: AccountType.CURRENT,
      currency: "EUR", openingBalance: toMinorUnits(3200, "EUR"),
      accountNumberMasked: "••••4471", isDemo: true, color: "#0a6cff", sortOrder: 0,
    },
  });
  const revolutEur = await db.account.create({
    data: {
      name: "Revolut", institution: "Revolut", type: AccountType.CURRENT,
      currency: "EUR", openingBalance: toMinorUnits(450, "EUR"),
      isDemo: true, color: "#191c1f", sortOrder: 1,
    },
  });
  const revolutUsd = await db.account.create({
    data: {
      name: "Revolut USD", institution: "Revolut", type: AccountType.CURRENT,
      currency: "USD", openingBalance: toMinorUnits(200, "USD"),
      isDemo: true, color: "#2b2f33", sortOrder: 2,
    },
  });
  const amex = await db.account.create({
    data: {
      name: "Amex Gold", institution: "American Express", type: AccountType.CREDIT_CARD,
      currency: "EUR", openingBalance: 0,
      accountNumberMasked: "••••1005", isDemo: true, color: "#c9a227", sortOrder: 3,
    },
  });
  const cash = await db.account.create({
    data: {
      name: "Cash", institution: "Wallet", type: AccountType.CASH,
      currency: "EUR", openingBalance: toMinorUnits(120, "EUR"),
      isDemo: true, color: "#3aa76d", sortOrder: 4,
    },
  });
  const savings = await db.account.create({
    data: {
      name: "Savings Account", institution: "Intesa Sanpaolo", type: AccountType.SAVINGS,
      currency: "EUR", openingBalance: toMinorUnits(8000, "EUR"),
      accountNumberMasked: "••••9012", isDemo: true, color: "#6a4cff", sortOrder: 5,
    },
  });

  for (let m = 4; m >= 0; m--) {
    await insertTransaction({
      accountId: intesa.id, date: monthsAgoOnDay(m, 1), description: "BONIFICO SALARY PAYROLL SRL",
      amount: 4200, currency: "EUR", categoryName: "Salary", transactionType: TransactionType.INCOME,
      externalId: `SAL-${m}`,
    });
    await insertTransaction({
      accountId: intesa.id, date: monthsAgoOnDay(m, 2), description: "SEPA RENT PAYMENT LANDLORD SRL",
      amount: -1100, currency: "EUR", categoryName: "Rent", transactionType: TransactionType.EXPENSE,
    });
    await insertTransaction({
      accountId: amex.id, date: monthsAgoOnDay(m, 15), description: "NETFLIX.COM",
      amount: -17.99, currency: "EUR", categoryName: "Streaming", transactionType: TransactionType.EXPENSE,
    });
    await insertTransaction({
      accountId: amex.id, date: monthsAgoOnDay(m, 22), description: "SPOTIFY P1234567",
      amount: -11.99, currency: "EUR", categoryName: "Streaming", transactionType: TransactionType.EXPENSE,
    });
    await insertTransaction({
      accountId: intesa.id, date: monthsAgoOnDay(m, 5), description: "ENEL ENERGIA BOLLETTA",
      amount: -78.4, currency: "EUR", categoryName: "Electricity", transactionType: TransactionType.EXPENSE,
    });
    await insertTransaction({
      accountId: intesa.id, date: monthsAgoOnDay(m, 6), description: "FASTWEB INTERNET FIBRA",
      amount: -29.9, currency: "EUR", categoryName: "Internet", transactionType: TransactionType.EXPENSE,
    });
    await insertTransaction({
      accountId: intesa.id, date: monthsAgoOnDay(m, 7), description: "TIM MOBILE RICARICA",
      amount: -14.9, currency: "EUR", categoryName: "Phone", transactionType: TransactionType.EXPENSE,
    });

    if (m < 4) {
      await insertTransaction({
        accountId: intesa.id, date: monthsAgoOnDay(m, 3), description: "PAYMENT TO AMERICAN EXPRESS",
        amount: -320, currency: "EUR", transactionType: TransactionType.EXPENSE,
      });
      await insertTransaction({
        accountId: amex.id, date: monthsAgoOnDay(m, 3), description: "PAYMENT RECEIVED - THANK YOU",
        amount: 320, currency: "EUR", transactionType: TransactionType.INCOME,
      });
    }
  }

  const groceryMerchants = ["POS 08/08 CARREFOUR MARKET MILANO", "ESSELUNGA SPA MILANO IT", "CONAD CITY VIA ROMA", "LIDL ITALIA SRL"];
  for (let w = 0; w < 18; w++) {
    const merchant = groceryMerchants[w % groceryMerchants.length];
    await insertTransaction({
      accountId: intesa.id, date: daysAgo(w * 7 + 2), description: merchant,
      amount: -(35 + Math.round(Math.random() * 45)), currency: "EUR",
      categoryName: "Groceries", transactionType: TransactionType.EXPENSE,
    });
  }

  const foodOut: [string, string, number][] = [
    ["POS MCDONALDS MILANO CENTRALE", "Restaurants", 12.5],
    ["UBER *EATS HELP.UBER.COM", "Delivery", 24.9],
    ["GLOVO APP PAYMENT", "Delivery", 19.4],
    ["BAR CENTRALE ESPRESSO", "Cafés", 4.2],
    ["STARBUCKS COFFEE MILANO", "Cafés", 6.8],
    ["RISTORANTE DA LUIGI", "Restaurants", 68.0],
    ["POS SUSHI KOI MILANO", "Restaurants", 41.5],
    ["JUST EAT ITALY SRL", "Delivery", 22.3],
  ];
  for (let i = 0; i < 16; i++) {
    const [desc, cat, base] = foodOut[i % foodOut.length];
    await insertTransaction({
      accountId: amex.id, date: daysAgo(3 + i * 5), description: desc,
      amount: -(base + Math.round(Math.random() * 8 * 10) / 10), currency: "EUR",
      categoryName: cat, transactionType: TransactionType.EXPENSE,
    });
  }

  for (let i = 0; i < 10; i++) {
    await insertTransaction({
      accountId: intesa.id, date: daysAgo(4 + i * 9), description: "UBER *TRIP HELP.UBER.COM",
      amount: -(8 + Math.round(Math.random() * 15)), currency: "EUR",
      categoryName: "Taxi", transactionType: TransactionType.EXPENSE,
    });
  }
  await insertTransaction({
    accountId: intesa.id, date: daysAgo(40), description: "ATM PRELIEVO BANCOMAT VIA DANTE",
    amount: -100, currency: "EUR", categoryName: "Cash withdrawal", transactionType: TransactionType.CASH_WITHDRAWAL,
  });
  await insertTransaction({
    accountId: intesa.id, date: daysAgo(41), description: "Q8 FUEL STATION AUTOSTRADA",
    amount: -62.3, currency: "EUR", categoryName: "Fuel", transactionType: TransactionType.EXPENSE,
  });
  await insertTransaction({
    accountId: intesa.id, date: daysAgo(75), description: "TRENITALIA BIGLIETTO MILANO ROMA",
    amount: -59.9, currency: "EUR", categoryName: "Trains", transactionType: TransactionType.EXPENSE,
  });

  await insertTransaction({
    accountId: amex.id, date: daysAgo(58), description: "RYANAIR BOOKING MILANO-LISBON",
    amount: -142.5, currency: "EUR", categoryName: "Flights", transactionType: TransactionType.EXPENSE,
  });
  await insertTransaction({
    accountId: amex.id, date: daysAgo(58), description: "BOOKING.COM HOTEL LISBOA",
    amount: -310, currency: "EUR", categoryName: "Hotels", transactionType: TransactionType.EXPENSE,
  });
  await insertTransaction({
    accountId: amex.id, date: daysAgo(55), description: "RESTAURANTE LISBOA CENTRO",
    amount: -48.6, currency: "EUR", categoryName: "Travel food", transactionType: TransactionType.EXPENSE,
  });
  await insertTransaction({
    accountId: cash.id, date: daysAgo(54), description: "TAXI LISBOA AIRPORT",
    amount: -22, currency: "EUR", categoryName: "Travel transport", transactionType: TransactionType.EXPENSE,
  });

  const shopping: [string, string, number][] = [
    ["POS 08/08 AMAZON EU LUXEMBOURG", "Other", 45.99],
    ["ZARA MILANO CORSO BUENOS AIRES", "Clothing", 89.0],
    ["MEDIA WORLD ELETTRONICA", "Electronics", 249.0],
    ["IKEA ITALIA RETAIL", "Home", 132.4],
    ["FARMACIA CENTRALE", "Pharmacy", 18.7],
    ["DECATHLON SPORT MILANO", "Other", 54.5],
  ];
  for (let i = 0; i < 12; i++) {
    const [desc, cat, base] = shopping[i % shopping.length];
    await insertTransaction({
      accountId: amex.id, date: daysAgo(6 + i * 8), description: desc,
      amount: -(base + Math.round(Math.random() * 20)), currency: "EUR",
      categoryName: cat, transactionType: TransactionType.EXPENSE,
    });
  }

  await insertTransaction({
    accountId: intesa.id, date: daysAgo(30), description: "STUDIO DENTISTICO DR ROSSI",
    amount: -90, currency: "EUR", categoryName: "Dental", transactionType: TransactionType.EXPENSE,
  });

  for (let m = 3; m >= 0; m--) {
    await insertTransaction({
      accountId: intesa.id, date: monthsAgoOnDay(m, 28), description: "COMPETENZE E SPESE CONTO",
      amount: -3.5, currency: "EUR", categoryName: "Bank fees", transactionType: TransactionType.FEE,
    });
  }
  await insertTransaction({
    accountId: savings.id, date: daysAgo(20), description: "INTERESSI CREDITORI",
    amount: 6.2, currency: "EUR", categoryName: "Interest", transactionType: TransactionType.INTEREST,
  });

  await insertTransaction({
    accountId: amex.id, date: daysAgo(12), description: "RIMBORSO ZARA RESO ARTICOLO",
    amount: 29.0, currency: "EUR", categoryName: "Clothing", transactionType: TransactionType.REFUND,
  });

  await insertTransaction({
    accountId: revolutUsd.id, date: daysAgo(25), description: "STRIPE PAYOUT FREELANCE CLIENT",
    amount: 650, currency: "USD", categoryName: "Freelance", transactionType: TransactionType.INCOME,
  });
  await insertTransaction({
    accountId: revolutUsd.id, date: daysAgo(10), description: "STRIPE PAYOUT FREELANCE CLIENT",
    amount: 480, currency: "USD", categoryName: "Freelance", transactionType: TransactionType.INCOME,
  });

  await insertTransaction({
    accountId: intesa.id, date: daysAgo(18), description: "TRANSFER TO OWN ACCOUNT REVOLUT",
    amount: -500, currency: "EUR", transactionType: TransactionType.EXPENSE,
  });
  await insertTransaction({
    accountId: revolutEur.id, date: daysAgo(17), description: "TOP-UP FROM INTESA SANPAOLO",
    amount: 500, currency: "EUR", transactionType: TransactionType.INCOME,
  });

  const revolutSpends: [string, string, number][] = [
    ["CINEMA MULTIPLEX MILANO", "Events", 12.5],
    ["THE DUBLINER PUB MILANO", "Nightlife", 34.0],
    ["STEAM GAMES PURCHASE", "Games", 19.99],
    ["BOARD GAME CAFE MILANO", "Hobbies", 15.0],
  ];
  for (let i = 0; i < 10; i++) {
    const [desc, cat, base] = revolutSpends[i % revolutSpends.length];
    await insertTransaction({
      accountId: revolutEur.id, date: daysAgo(2 + i * 6), description: desc,
      amount: -(base + Math.round(Math.random() * 10)), currency: "EUR",
      categoryName: cat, transactionType: TransactionType.EXPENSE,
    });
  }

  await reapplyRulesToAllTransactions();
  await autoMatchTransfers();
  await detectRecurringSeries();

  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
  const budgetDefs: [string, number][] = [["Groceries", 400], ["Restaurants", 200], ["Transportation", 150]];
  for (const [catName, amount] of budgetDefs) {
    const cat = await db.category.findFirst({ where: { name: catName } });
    if (!cat) continue;
    await db.budget.create({
      data: { categoryId: cat.id, amount: toMinorUnits(amount, "EUR"), currency: "EUR", period: "MONTHLY", startDate: monthStart, isDemo: true },
    });
  }
  const entertainment = await db.category.findFirst({ where: { name: "Entertainment" } });
  if (entertainment) {
    await db.budget.create({
      data: { categoryId: entertainment.id, amount: toMinorUnits(100, "EUR"), currency: "EUR", period: "MONTHLY", startDate: monthStart, isDemo: true },
    });
  }

  await db.settings.update({ where: { id: 1 }, data: { demoDataLoaded: true } });
}

/** Delete all demo-flagged data, then reseed it fresh. */
export async function resetDemoData(): Promise<void> {
  const demoAccountIds = (await db.account.findMany({ where: { isDemo: true }, select: { id: true } })).map((a) => a.id);
  await db.$transaction([
    db.transferMatch.deleteMany({ where: { legOut: { isDemo: true } } }),
    db.transaction.deleteMany({ where: { isDemo: true } }),
    db.budget.deleteMany({ where: { isDemo: true } }),
    db.recurringSeries.deleteMany({ where: { accountId: { in: demoAccountIds } } }),
    db.account.deleteMany({ where: { isDemo: true } }),
  ]);
  await seedDemoData();
}
