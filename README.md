# Biz-Sim

A fully simulated business sandbox: start almost any legal business, and run
it against an independently-simulated economy, employees, customers, and
competitors. No scripted outcomes — see `docs/ARCHITECTURE.md` for the full
design (engine architecture, database schema, tick pipeline, event system,
and the phase-by-phase implementation roadmap).

> **HQ**, the desktop command center for the window cleaning business, is a separate app in [`hq/`](hq/README.md).

## Status

Phases 1–4 are implemented:

- **Phase 1 — engine skeleton**: a deterministic daily tick loop with a
  working `EconomySystem` (inflation/interest/unemployment with a
  regime-switching business cycle), persisted through Prisma/Postgres.
- **Phase 2 — company & finance**: a full accrual 3-statement financial
  model (income statement, balance sheet, cash flow) built from a
  transaction ledger; `FinanceSystem` accrues daily overhead, straight-line
  depreciation, and amortized loan service each tick; players can take
  loans (priced off the live economy interest rate) and buy depreciable
  equipment. The balance sheet invariant (Assets = Liabilities + Equity) is
  enforced by construction and covered by a dedicated test.
- **Phase 3 — employees**: a deterministic labor market (candidate pools
  generated from a forked, non-committing RNG, priced off the live
  unemployment rate) backs hire/fire/raise/promote/train actions.
  `EmployeeSystem` drifts each employee's stress/happiness/burnout/loyalty/
  skill/wage-expectation daily, rolls for mistakes and resignations, and
  accrues payroll — which flows into `FinanceSystem`'s tax calculation and
  gets its own income-statement line.
- **Phase 4 — customers & market**: revenue finally enters the
  simulation. Three generic customer segments (budget/mainstream/quality
  -seeker), derived purely from industry data, decide daily demand via a
  price/quality/reputation utility model; `SalesSystem` fulfills what
  capacity (employee headcount) allows, generates revenue/COGS
  transactions, drifts brand reputation toward the day's satisfaction, and
  posts word-of-mouth reviews. Players set price; `FinanceSystem`'s tax
  calculation now covers real revenue, not just expenses.

Everything else in the roadmap (competitors, marketing, supply chain,
expansion, ...) is designed but not yet built.

## Getting started

Requires a local Postgres instance.

```bash
cp .env.example .env   # point DATABASE_URL at your Postgres instance
npm install
npm run db:migrate     # applies prisma/migrations
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

- `npm run dev` — start the dev server
- `npm run build` / `npm run start` — production build/run
- `npm run lint` — ESLint
- `npm test` — unit tests (Vitest)
- `npm run db:migrate` / `npm run db:studio` — Prisma migrations / Studio

## Project layout

- `src/engine/` — the pure-TypeScript simulation core (state, systems,
  event types, seeded RNG, data-driven industry/event catalogs). No
  framework or database imports — see `docs/ARCHITECTURE.md` §2–§8.
- `src/server/` — Prisma client, `GameService` (engine ⇄ database glue).
- `src/app/` — Next.js App Router pages and API routes.
- `src/features/`, `src/components/`, `src/stores/`, `src/lib/` — UI layer.
- `tests/unit/` — engine unit tests (the bulk of coverage; pure functions,
  no database).
