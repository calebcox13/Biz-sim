# Biz-Sim — Architecture & Roadmap (v0.1 design doc)

Status: **proposed, not yet implemented**. Nothing in `src/` exists yet. This
document is the deliverable for "design the architecture" and is the basis
for approval before any module is coded.

---

## 1. Philosophy → engineering consequences

The brief asks for "every customer/employee/competitor simulated
independently, nothing scripted." Two of those claims need an explicit,
honest engineering translation before code gets written:

- **Employees & competitors**: bounded in count (tens to low hundreds of
  employees per company, single-digit to low tens of competitors per
  market). These get **full 1:1 agent simulation** — real rows, real state,
  real decision functions.
- **Customers**: unbounded in principle. Simulating millions of individual
  customer agents per tick in a web app doesn't scale and wouldn't be
  honest engineering. Instead we use the technique real market/city
  simulators use: **statistical customer segments** (a segment = a
  population with a distribution over budget, quality-sensitivity,
  loyalty, etc., aggregated with closed-form/utility math) for bulk demand,
  plus a bounded pool of **sampled "named" individual customers** who get
  promoted out of a segment when they do something narratively relevant
  (write a review, become a repeat/VIP, anchor a referral chain). This
  gives the individual-customer *feel* (reviews, loyalty arcs, referrals)
  without pretending we're solving an O(millions) per-tick agent
  simulation. This tradeoff is called out here explicitly rather than
  silently — flag it if you want true per-customer agents instead (it's
  possible, just changes the scaling story and infra needs).

Everything else in the brief — employees, competitors, economy, supply
chain, events — is simulated as literal, independent, stateful entities
with no scripted outcomes; only probability distributions and decision
functions are authored, not results.

---

## 2. High-level architecture

Three layers, strict dependency direction (engine knows nothing about the
other two):

```
┌─────────────────────────────────────────────┐
│  UI (Next.js App Router, React, Tailwind)    │  depends on →  Server layer
├─────────────────────────────────────────────┤
│  Server (API routes, services, Prisma/DB)    │  depends on →  Engine
├─────────────────────────────────────────────┤
│  Engine (pure TypeScript, zero framework/DB  │  depends on →  nothing
│  imports — could be published as its own     │
│  package later without changes)              │
└─────────────────────────────────────────────┘
```

**Engine** is a pure function core: `tick(state, context, rng) → { state,
events }`. No I/O, no framework. This is what makes it unit-testable,
deterministic, and replayable, and it's the piece that has to stay
industry-agnostic and data-driven for the "add industries without
rewriting core" requirement to actually hold.

**Server** owns persistence and turns HTTP requests into engine calls:
loads a `GameState` (materialized from DB), calls `tick()` N times, writes
back the result + the day's events, returns a report to the client.

**UI** is a fairly conventional dashboard app: Zustand for local/session UI
state (selected panel, modal state, chart filters — *not* simulation
truth), TanStack Query for server state (fetching game/company/report
data), Recharts for charts.

### Why not a "live" always-ticking server?

Next.js on typical serverless/edge deployment doesn't give us a
long-running background process for free. Rather than fake continuity, the
design is **explicit turn-based ticking**: the world advances one day at a
time when the client requests it (manual "Advance Day" or an auto-play
loop that calls the API every N ms while unpaused, at 1x/2x/max speed).
This is honest about the deployment model and still *feels* continuous to
the player. A true background-worker mode (for offline progression while
the player isn't connected) is called out as an optional Phase-9+ infra
addition (e.g., a queue worker/cron hitting the same `tick()` endpoint) —
not required for the game to be complete, additive later.

---

## 3. Folder structure

```
biz-sim/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── src/
│   ├── engine/                      # pure TS simulation core
│   │   ├── state/                   # GameState & entity type defs
│   │   ├── systems/                 # one file per system, see §5
│   │   ├── data/                    # data-driven config (the extensibility point)
│   │   │   ├── industries/          # IndustryDefinition per business type
│   │   │   ├── events/              # RandomEventDefinition catalog
│   │   │   └── archetypes/          # competitor personalities, employee personas
│   │   ├── agents/                  # Agent interface + rule-based impls (competitors, customers)
│   │   ├── rng/                     # seeded PRNG (deterministic, replayable)
│   │   ├── events/                  # DomainEvent union + in-tick event bus
│   │   ├── save/                    # (de)serialize GameState, migrations
│   │   ├── pipeline.ts              # tick() orchestrator: system order & deps
│   │   └── index.ts                 # public engine API surface
│   ├── server/
│   │   ├── db/                      # Prisma client singleton, repositories (one per aggregate)
│   │   ├── services/                # GameService, CompanyService, SaveService... (engine ⇄ db glue)
│   │   └── auth/
│   ├── app/                         # Next.js App Router
│   │   ├── (marketing)/             # landing/login, unauthenticated
│   │   ├── (game)/                  # authenticated game shell
│   │   │   ├── dashboard/
│   │   │   ├── company/[id]/
│   │   │   ├── employees/
│   │   │   ├── market/
│   │   │   ├── finance/
│   │   │   └── settings/
│   │   └── api/
│   │       ├── games/[id]/advance/  # POST → runs tick(s)
│   │       ├── saves/
│   │       └── auth/
│   ├── features/                    # feature-folder UI: <feature>/{components,hooks,api}
│   │   ├── dashboard/ hiring/ marketing/ finance/ pricing/ expansion/ ...
│   ├── components/ui/               # shared design-system primitives
│   ├── stores/                      # Zustand: UI-only state
│   ├── lib/                         # generic utilities (formatting, zod schemas, etc.)
│   └── types/
├── tests/
│   ├── unit/                        # engine systems, pure — the bulk of coverage
│   ├── integration/                 # API routes + Prisma (test DB)
│   └── e2e/                         # Playwright, golden-path flows
├── docs/
│   └── ARCHITECTURE.md              # this file
└── package.json
```

Single Next.js app, not a literal monorepo — the `src/engine` boundary is
enforced by convention + lint rule (no imports from `next`, `react`,
`@prisma/client`, etc. inside `engine/`), not by package boundaries. It can
be extracted into a real workspace package later with no redesign if
that's ever needed.

---

## 4. Database schema (Prisma, key models)

```prisma
model User {
  id        String     @id @default(cuid())
  email     String     @unique
  saveSlots SaveSlot[]
}

model SaveSlot {
  id           String       @id @default(cuid())
  userId       String
  slotIndex    Int                     // 0..N, multiple slots per user
  name         String
  gameSession  GameSession?
  updatedAt    DateTime     @updatedAt
  @@unique([userId, slotIndex])
}

model GameSession {
  id             String   @id @default(cuid())
  saveSlotId     String   @unique
  schemaVersion  Int                 // for versioned save migrations
  seed           String              // seeded RNG state, replayability
  currentDay     Int      @default(0)
  speed          String   @default("paused") // paused|1x|2x|max
  economy        EconomyState?
  companies      Company[]
  industries     IndustryRef[]       // seeded mirror of engine data catalog in use
  eventLog       EventLogEntry[]
  createdAt      DateTime @default(now())
}

model EconomyState {
  id              String  @id @default(cuid())
  gameSessionId   String  @unique
  inflationRate   Float
  interestRate    Float
  unemploymentRate Float
  cyclePhase      String   // expansion|peak|recession|trough
  history         Json     // time series, capped/rolled-up for older days
}

// A Company row represents BOTH the player's company and every AI
// competitor — same shape, same finance/employee machinery, differing only
// in `isPlayer` and `aiArchetype`. Big DRY + realism win: competitors are
// full companies, not a scoreboard.
model Company {
  id             String     @id @default(cuid())
  gameSessionId  String
  isPlayer       Boolean
  aiArchetype    String?              // null for player; e.g. "aggressive-discounter"
  name           String
  industryId     String
  cash           Float
  brandReputation Float
  foundedDay     Int
  locations      Location[]
  employees      Employee[]
  loans          Loan[]
  campaigns      MarketingCampaign[]
  transactions   Transaction[]
  reviews        Review[]
  ownedBy        CapTable?
}

model Location {
  id           String   @id @default(cuid())
  companyId    String
  cityId       String
  openedDay    Int
  inventory    InventoryItem[]
}

model Employee {
  id           String   @id @default(cuid())
  companyId    String
  locationId   String?
  name         String
  role         String
  skills       Json      // Record<SkillId, number>
  experience   Float
  personality  Json      // Big-Five-ish traits driving behavior
  ambition     Float
  reliability  Float
  happiness    Float
  stress       Float
  burnout      Float
  loyalty      Float
  wage         Float
  wageExpectation Float
  hiredDay     Int
  status       String    // active|resigned|fired|onLeave
}

// Statistical demand layer (see §1) — one row per city × industry × segment
model CustomerSegment {
  id              String @id @default(cuid())
  gameSessionId   String
  cityId          String
  industryId      String
  population      Int
  budgetDist      Json    // distribution params, not per-person rows
  qualitySensitivity Float
  priceSensitivity   Float
  loyaltyBaseline    Float
}

// Bounded pool of individually-tracked customers, promoted from a segment
model NamedCustomer {
  id            String @id @default(cuid())
  segmentId     String
  companyId     String?              // current primary vendor, if any
  satisfaction  Float
  loyalty       Float
  purchaseFreq  Float
  reviewHistory Json
  referredBy    String?
}

model Supplier { id String @id @default(cuid()) gameSessionId String name String reliability Float priceIndex Float }
model InventoryItem { id String @id @default(cuid()) locationId String sku String qty Float reorderPoint Float }
model Loan { id String @id @default(cuid()) companyId String principal Float rate Float termDays Int remaining Float }
model CapTable { id String @id @default(cuid()) companyId String @unique entries Json /* investor stakes */ }
model MarketingCampaign { id String @id @default(cuid()) companyId String channel String budgetPerDay Float startDay Int endDay Int }
model Transaction { id String @id @default(cuid()) companyId String day Int kind String amount Float memo String }
model Review { id String @id @default(cuid()) companyId String namedCustomerId String? rating Int text String day Int }
model EventLogEntry { id String @id @default(cuid()) gameSessionId String day Int type String payload Json }
model IndustryRef { id String @id @default(cuid()) gameSessionId String industryKey String } // points at engine data catalog entry
```

Notes:
- Frequently-recomputed scalar time series (economy history, KPI rollups)
  use `Json` columns rather than one-row-per-day tables, to avoid
  unbounded row growth over an "indefinite" simulation; older history gets
  downsampled (daily → weekly → monthly resolution) past a rolling window.
- Every entity that needs one carries a `gameSessionId`/`companyId` FK for
  save isolation; a save is just "everything under this `GameSession`."

---

## 5. Simulation engine: tick pipeline

One tick = one in-game day. Systems run in a fixed, declared order because
later systems legitimately depend on earlier ones' output within the same
day (e.g., marketing spend must be resolved before customers decide where
to buy). Each system is a pure function:

```ts
type System = (
  state: GameState,
  ctx: TickContext,       // day number, industry/event data catalogs
  rng: SeededRng,
  eventsSoFar: DomainEvent[]   // cumulative, this tick
) => { state: GameState; events: DomainEvent[] };
```

Order:

1. **EconomySystem** — macro variables via mean-reverting stochastic
   process + regime switching (expansion/peak/recession/trough), driving
   inflation/interest/unemployment.
2. **LaborMarketSystem** — candidate pool & wage-expectation drift from
   unemployment/inflation.
3. **SupplyChainSystem** — supplier price/availability drift, inventory
   consumption/restock, stockout risk.
4. **CompetitorAISystem** — each AI `Company` runs its archetype's
   `Agent.decide()` (pricing, hiring, marketing spend, expansion,
   acquisition attempts) — utility-scored candidate actions, not scripted
   outcomes.
5. **MarketingSystem** — resolves active campaigns into
   awareness/reputation deltas per company, with decay.
6. **CustomerDemandSystem** — for each `CustomerSegment`, a discrete-choice
   (logit-style) utility model over price/quality/convenience/brand/
   marketing-exposure/economic-conditions allocates demand across
   companies in that city/industry; `NamedCustomer`s get individually
   evaluated and can be promoted/demoted from the segment pool.
7. **SalesFulfillmentSystem** — demand → transactions, constrained by
   labor capacity/inventory; unmet demand becomes lost-sale signal fed
   back into next day's reputation.
8. **EmployeeSystem** — morale/stress/burnout/loyalty update from
   workload, wage-vs-expectation gap, culture, manager actions;
   resolves resignations, raise negotiations, training effects, mistakes.
9. **FinanceSystem** — rolls the day's transactions + payroll +
   depreciation + interest + accrued tax into ledger entries; recomputes
   income statement / balance sheet / cash flow / runway.
10. **RiskEventSystem** — rolls the `RandomEventDefinition` catalog
    (lawsuits, disasters, PR incidents, equipment failure...), weighted by
    company/industry/location state and mitigations (insurance, SOPs).
11. **ReputationSystem** — folds the day's satisfaction/mistakes/events
    into review generation, word-of-mouth propagation, online-review
    aggregate score.
12. **NotificationSystem** — turns the day's `DomainEvent[]` into
    player-facing tasks/alerts/calendar items.
13. **PersistenceSystem** *(server-side wrapper, not engine-internal)* —
    diffs new state against old, writes changed rows, appends
    `EventLogEntry` rows.

`pipeline.ts` just `reduce()`s this list; adding a system means adding one
entry with declared position, not touching others — that's the "every
variable interacts logically" requirement made concrete without a big-ball-
of-mud update function.

**Determinism**: every stochastic draw goes through one seeded PRNG stored
in the save. Same seed + same decisions replayed = same outcome. This
buys unit-testability (assert exact outcomes for a given seed) and, later,
a replay/audit feature for free.

---

## 6. Event system

- `DomainEvent` is a discriminated union (`{ type: 'employee.resigned',
  payload }`, `{ type: 'competitor.priceChange', payload }`, etc.) — the
  vocabulary every system emits into and later systems/UI read from.
- Systems accumulate events in-tick (`eventsSoFar`), so e.g.
  `ReputationSystem` can react to a `sales.stockout` event emitted earlier
  the same day.
- **Random/scheduled events** are data, not code: `RandomEventDefinition`
  = `{ id, category, eligibility(state) => boolean, weight(state) =>
  number, apply(state, rng) => Partial<state> }`, authored as plain files
  under `engine/data/events/*.ts` and registered in a catalog.
  `RiskEventSystem` filters by eligibility, weighted-samples via the
  seeded RNG, applies effects. New event = new data file, zero engine
  changes.
- Persisted `EventLogEntry` rows are the activity feed / notification
  center / calendar data source in the UI — no separate notification
  model needed.

---

## 7. AI agents & extensibility for future agent types

```ts
interface Agent<TSelf> {
  decide(state: ReadonlyGameState, self: TSelf, rng: SeededRng): AgentAction[];
}
```

- **Competitors today**: rule-based/utility-AI implementations per
  archetype (`aggressive-discounter`, `premium-innovator`,
  `conservative-operator`, ...), scoring candidate actions
  (price change, hire, launch campaign, open location, acquire) and
  picking the highest-utility legal one(s) each tick.
- Because the interface is state-in/actions-out with no dependency on
  *how* the decision is made, a future **LLM-backed agent** can implement
  the same `Agent` interface (prompt the model with a state summary,
  parse structured actions back) and drop into `CompetitorAISystem`
  without touching engine internals. Same slot is designed to eventually
  host employee/CEO, investor, and government agents — the brief's "design
  so additional AI agents can later control X without changing core
  architecture" requirement, made literal via one interface reused per
  entity type rather than bespoke logic per feature.

---

## 8. Extensibility for new industries

```ts
interface IndustryDefinition {
  id: string;
  name: string;
  category: string;
  offerings: OfferingDef[];       // services/products: base cost, price band, quality curve
  requiredSkills: SkillRequirement[];
  equipment: EquipmentDef[];
  customerSegmentWeights: Record<SegmentArchetype, number>;
  seasonality: SeasonCurve;
  regulatoryBurden: number;
  startupCostRange: [number, number];
  // optional escape hatch for industries with genuinely unique mechanics
  // (SaaS churn/MRR vs. restaurant table-turnover vs. construction bidding)
  customHooks?: Partial<Record<SystemName, CustomHook>>;
}
```

Adding "Window Cleaning" or "SaaS" is authoring one data file under
`engine/data/industries/`, validated with Zod at load time. Generic
systems (demand, finance, employees) never special-case an industry by
name — only by the data the industry declares. `customHooks` exists so a
genuinely industry-specific mechanic doesn't force a bad generic
abstraction onto everything else, without becoming an if/else ladder in
core systems.

---

## 9. Save system

- `SaveSlot` (N per user) ↔ one `GameSession`. Autosave persists the
  latest snapshot after every N ticks (configurable; default: every day).
- **Export**: serialize `GameSession` + related rows to a versioned JSON
  document (`{ schemaVersion, seed, day, ...entities }`), downloadable.
- **Import**: validate against current schema; if `schemaVersion` is
  older, run it through a linear chain of migration functions
  (`engine/save/migrations/001-.ts`, `002-...ts`, ...) before loading —
  same pattern as DB migrations, applied to save JSON instead.
- Determinism (§5) means an exported save + its seed is also a replayable
  audit trail, not just a snapshot.

---

## 10. Testing strategy

- **Unit** (bulk of coverage): each system tested as a pure function with
  fixed seeds — "given this state and this seed, EmployeeSystem produces
  exactly this resignation." Fast, no DB.
  Industry/event data files get schema + sanity tests (prices > 0, weights
  sum sanely, etc.).
- **Integration**: API routes against a real test Postgres — advance-day
  endpoint, save/load round-trip, export/import round-trip including a
  migration case.
- **E2E** (Playwright): golden path — create game → pick industry → hire
  an employee → advance several days → see revenue/cash move → check a
  dashboard chart renders.

---

## 11. Implementation roadmap

Each phase ships a working, tested, integrated slice — no phase leaves the
build broken or half-wired.

| Phase | Scope |
|---|---|
| 0 | Scaffolding: Next.js + TS + Tailwind + Prisma + Postgres, lint/test tooling, CI, base app shell, dark mode |
| 1 | Engine skeleton: `GameState` types, seeded RNG, `pipeline.ts`, one real system (Economy) end-to-end incl. save/load — prove the loop with a minimal "start game → advance day → cash changes" UI |
| 2 | Company & Finance: full income statement/balance sheet/cash flow, transactions, taxes, loans, depreciation + Finance dashboard |
| 3 | Employees: hire/fire/promote/train, skills/morale/stress/burnout/loyalty/wage negotiation/resignation + Employees UI |
| 4 | Customers & Market: segments + demand/utility model, pricing, satisfaction, reviews, word-of-mouth + Market UI |
| 5 | Marketing & Brand: campaigns, channels, reputation/social sentiment, ROI reporting |
| 6 | Competitors: AI archetypes, `Agent` interface, competitive dynamics (undercutting, poaching, expansion, acquisition) |
| 7 | Supply chain & inventory: suppliers, contracts, stock levels, stockouts, quality variance |
| 8 | Economy & random events: boom/recession cycles, inflation/interest, event catalog (lawsuits, disasters, PR), insurance mitigation |
| 9 | Expansion & corporate actions: multi-location, franchising, M&A, funding rounds, IPO |
| 10 | Save system polish: multiple slots, export/import, versioned migrations, autosave tuning |
| 11 | Industry content pack: author the ~15 example industries as data files, proving the extensibility claim |
| 12 | Hardening: full engine test coverage, perf pass (segment math at scale, snapshot size), accessibility pass, dashboard/charts/notifications/calendar/tasks UI polish |
| 13 (stretch) | AI-agent upgrade path: reference LLM-backed `Agent` implementation for one entity type, documented as the pattern for the rest |

---

## 12. Open decisions needing your call before Phase 0 starts

1. **Deployment/DB target** — Vercel + hosted Postgres (Neon/Supabase), or
   something else you already have?
2. **Auth** — real accounts (NextAuth + email/OAuth) or single-local-player
   for now, auth deferred?
3. **Customer modeling** — confirm the segment + sampled-named-customer
   hybrid (§1) is acceptable, vs. wanting a different scalability
   tradeoff.
4. **Starting scope** — build Phases 0–2 next (scaffold → engine skeleton →
   finance), or reprioritize (e.g., employees or customers before
   finance)?
