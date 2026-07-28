# Biz-Sim

A fully simulated business sandbox: start almost any legal business, and run
it against an independently-simulated economy, employees, customers, and
competitors. No scripted outcomes — see `docs/ARCHITECTURE.md` for the full
design (engine architecture, database schema, tick pipeline, event system,
and the phase-by-phase implementation roadmap).

## Status

Phases 1–2 are implemented:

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

Everything else in the roadmap (employees, customers, competitors,
marketing, supply chain, expansion, ...) is designed but not yet built.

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
