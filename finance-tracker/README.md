# Finch — Personal Transaction Tracker & Budgeting Dashboard

A self-hosted personal finance app: import bank statements (CSV/Excel), track
multiple accounts and currencies, auto-categorize spending, budget, and see
net worth over time — with correctness of the financial logic treated as the
priority over visual polish.

## Stack

- **Next.js 16** (App Router, Server Actions, TypeScript, strict mode)
- **Prisma 7** + **SQLite** (via the `better-sqlite3` driver adapter) — swap
  the adapter for `@prisma/adapter-pg` and point `DATABASE_URL` at Postgres
  to scale up; the schema and every query use standard Prisma, so nothing
  else needs to change.
- **Tailwind CSS v4**, **Recharts**, **lucide-react**
- CSV parsing via `papaparse`, Excel via `xlsx` (SheetJS) — both run
  **inside this app's own server**, not a third-party API.

## Getting started

```bash
npm install            # also runs `prisma generate` (postinstall)
npm run db:setup        # applies migrations + loads demo data
npm run dev
```

Open http://localhost:3000 — it redirects to `/dashboard`.

Useful scripts:

| Script | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build && npm start` | Production build/run |
| `npm run db:setup` | Apply migrations, then seed demo data (safe to re-run) |
| `npm run db:seed` | Re-run the seed script alone |
| `npm run db:reset` | Drop and recreate the SQLite DB from scratch |

The demo data (6 accounts across EUR/USD, ~150 transactions, budgets,
recurring payments, transfers, a credit-card payment) is clearly flagged
(`isDemo`) and can be reset or removed from **Settings → Data & privacy**.

## Data model & financial correctness

The full design is in `prisma/schema.prisma`. The choices that matter most:

- **Money is always an integer in minor units (cents)** — see `src/lib/money.ts`.
  No floating-point currency math anywhere.
- **Sign convention is universal**: expenses negative, income/refunds
  positive, on every transaction regardless of type. A refund reduces net
  spend in its category instead of showing up as income.
- **Transfers are explicit, not inferred at read time.** `src/lib/transfers.ts`
  matches two legs (opposite sign, similar amount, close in time, different
  accounts) and records a `TransferMatch` row; both legs get
  `transactionType = TRANSFER` and are excluded from every income/expense
  aggregation (`src/lib/analytics.ts`, `src/lib/budgets.ts`). This is also
  how credit-card payments are handled — paying off a card from a checking
  account is the same pattern as any other internal transfer, so the
  purchase and the payment are never double-counted.
- **Account balance vs. spending are different computations on purpose.**
  `getAccountBalance()` sums *every* transaction (including transfer legs,
  since money really did move) plus the opening balance — this is what
  reconciliation checks against a bank statement. Spend/income aggregation
  explicitly excludes `TRANSFER` type transactions. Mixing these up is the
  single easiest way to get a finance app wrong, so they're kept as
  separate functions in separate modules (`src/lib/balances.ts` vs.
  `src/lib/analytics.ts`).
- **Currency conversion never touches the original data.** Every transaction
  keeps `originalAmount`/`originalCurrency` (immutable, as imported) and
  `amount`/`currency` (canonical, in the account's own currency). A cached
  `baseAmount`/`baseCurrency`/`exchangeRate` triplet is kept for fast
  dashboard aggregation in the user's chosen base currency, and gets
  recomputed via `recomputeAllConversions()` whenever the base currency or
  an exchange rate changes — but the source of truth is always the
  `ExchangeRate` table plus `getExchangeRate()` (nearest-date fallback,
  triangulates through EUR if a direct pair is missing). No live FX API is
  wired up (avoids an unnecessary external dependency for a personal-finance
  tool); a deterministic local rate table is seeded instead, and the lookup
  function is written so a real API could populate the same table later
  without any other code changing.
- **Duplicate imports are never silent.** Every transaction gets a
  `dedupeHash` (account + date + amount + currency + normalized
  description). The import wizard checks new rows against it plus
  reference-ID and near-date/amount matches, and always surfaces candidates
  for review (default: skip) rather than silently dropping or silently
  re-importing them.
- **Category rollups**: a budget or chart set on a parent category (e.g.
  "Transportation") includes spending in its subcategories (e.g. "Taxi",
  "Fuel") — see the comments in `src/lib/budgets.ts` and
  `src/lib/analytics.ts`.

## Import pipeline

`src/lib/import/` is the whole pipeline, kept UI-agnostic:

- `parse.ts` — CSV (`papaparse`) and Excel (`xlsx`) → a common `{ headers, rows }` shape.
- `detect.ts` — heuristic column detection (English + Italian/French/German
  keyword dictionary, e.g. Intesa Sanpaolo's *Data/Descrizione/Dare/Avere/Saldo*
  is recognized out of the box) with a confidence score per column.
- `normalize.ts` — EU (`1.234,56`) vs. US (`1,234.56`) number parsing, flexible
  date parsing, currency-symbol detection.
- `pipeline.ts` — turns mapped rows into candidate transactions, collecting
  a reason for every row that can't be parsed (never silently dropped).

The wizard (`/import`) walks: upload → column mapping (editable, with a
saved-profile auto-match by header signature) → duplicate review → commit,
then offers to save the mapping as a reusable **Import Profile**.

## Project layout

```
prisma/schema.prisma      Full data model (accounts, transactions, categories,
                           rules, budgets, exchange rates, transfers, ...)
prisma/seed.ts             Entry point for `prisma db seed` (calls lib/demo-seed.ts)
src/lib/                   Framework-agnostic domain logic — money, currency,
                           categories, merchant normalization, dedupe, rules
                           engine, transfer matching, recurring detection,
                           budgets/forecasting, analytics, net worth,
                           reconciliation, CSV/XLSX export, import pipeline.
src/actions/                "use server" wrappers around lib/ for the UI —
                           this is the only layer that calls revalidatePath.
src/app/                   Routes (dashboard, transactions, accounts, budgets,
                           analytics, net-worth, recurring, import, settings)
                           plus CSV/XLSX export route handlers under app/api.
src/components/            UI, grouped by feature area.
```

## Privacy

This is meant to run locally for personal use:

- Bank statement files are parsed by this app's own server — never sent to
  any third-party API.
- Account numbers/IBANs are masked (last 4 digits) *before* being written to
  the database — the full number is never persisted.
- No exchange-rate or transaction data is sent anywhere; currency conversion
  uses a local rate table.
- **Settings → Data & privacy** lets you wipe all financial data (accounts,
  transactions, budgets, imports) in one action, or reset/remove the demo
  data specifically.

## Known trade-offs

- SQLite is used for zero-setup local use; the Prisma driver-adapter split
  means moving to Postgres is a config change, not a rewrite.
- The `xlsx` (SheetJS) package has a couple of known advisories with no
  upstream fix at the time of writing; risk is limited here because files
  are parsed locally and are expected to be your own bank exports, not
  arbitrary untrusted input from strangers.
- Recurring-payment detection and automatic transfer matching are
  heuristic. Both are reviewable/reversible from the UI (Recurring page;
  Settings → Transfer matching) rather than applied silently.
