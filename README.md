# Sentinel — fleet telematics, risk and parts intelligence

**Case study** · sole engineer and operator · May 2026 – present · TypeScript monorepo in production

Sentinel is the fleet-intelligence suite I designed, built and run for a UAE car-rental group. One sign-in opens
three apps over one PostgreSQL database:

| App | The question it answers |
|---|---|
| **Track** | Where is every car, and which of its events are *true* and worth someone's attention right now? |
| **Risk** | Which renter or rental is dangerous, and what is exposed? |
| **Parts** | What does a spare part really cost on the UAE market today? |

> This repository is a write-up plus a small clean-room demo. The production code belongs to my employer and is not
> published; the employer is not named; every number below was measured from the production repository or a dated
> internal report.

---

## The problem

The fleet's GPS provider sent its own alerts, and operations staff had stopped trusting them: when measured, fewer
than three in four were right, and none was tied to the rental, the renter or what to do next. A first version of
our own alerting made the noise worse — about a thousand Telegram messages a day. Under the noise were real problems
nobody could see: cars driven with no contract, renters who speed every day, fines nobody linked to a contract,
readings that silently never arrived.

The goal was not "more alerts". It was **fewer, true alerts, each tied to a rental and an action, and a system that
can prove what it says**.

## What I built

- **Validated telemetry.** Every 15-second GPS reading passes 12 physics and continuity checks (implied speed,
  acceleration, heading against direction of travel, stale or future fixes, a parked car that "moves", a speed that
  contradicts the position…) and is graded TRUSTED, DEGRADED or REJECTED with its reasons stored.
- **Verify before send.** Each event is checked against independent evidence (road-matched speed limits from 254K
  OpenStreetMap segments, police fines, the ERP's contracts) and gated PAGE / HOLD / RECORD. An outgoing truth check
  tests every claim a message makes before it leaves, and every alert carries a plain-language "why" card in English
  and Arabic.
- **Self-audit.** Every night Sentinel walks the provider's own record of the day, restores readings that never
  reached us and turns red above 0.2% missing. A *two-clock rule* treats a jump as impossible only if it is impossible
  on both the device clock and the received clock.
- **Renter risk.** The manager's 7-input model plus a measured extension; a hand-over score frozen per rental and a
  live score that moves with confirmed events; risk lifts re-fitted by iterative proportional fitting with shrinkage,
  trained on older rentals and tested on later rentals the fit never saw.
- **Customer screening.** New customers screened within ten minutes against eight public sanctions lists (UN, OFAC ×2,
  UK, EU, Canada, Australia, UAE), with a review queue and a stored screening certificate.
- **Parts intelligence.** 29 parts-price sources, each checked against its robots.txt and terms; workshops
  de-duplicated from 558 names to 395 entities.
- **Operations layer.** A notification hub (Telegram, WhatsApp, internal CRM notes), one duty per case per
  department that closes on evidence, and a no-sign-in operations board.
- **AI behind switches.** Claude-based invoice reading, case summaries and conversation summaries are built with
  spend caps and personal-data masking, and ship switched off until each one is proven.

## Architecture

```mermaid
flowchart LR
  subgraph Sources
    GPS[GPS provider API<br/>15 s polling]
    ERP[ERP<br/>read-only JSON-RPC]
    OSM[OpenStreetMap<br/>road limits]
    LISTS[Public sanctions lists]
    PARTS[Parts websites]
  end
  subgraph Workers
    ING[Ingest + validate]
    AUD[Nightly self-audit]
    SCR[Parts scraper]
  end
  subgraph Core["packages (hexagonal)"]
    DOM[domain<br/>pure rules]
    APP[application<br/>services]
    INF[infra<br/>messaging, PDF, sheets]
  end
  DB[(PostgreSQL<br/>tenant-scoped)]
  subgraph Apps["Next.js apps"]
    TRK[Track]
    RSK[Risk]
    PRT[Parts]
  end
  GPS --> ING --> DOM
  AUD --> GPS
  ERP --> APP
  OSM --> DOM
  LISTS --> APP
  PARTS --> SCR --> APP
  DOM --> APP --> DB
  APP --> INF
  DB --> TRK & RSK & PRT
```

- **Hexagonal monorepo** (pnpm + Turborepo): `domain` holds pure, testable rules; `application` composes them;
  `infra` and provider adapters sit at the edge; the GPS side is a port with swappable provider adapters, so a new
  tracker or provider does not touch a rule.
- **Tenant isolation in the data layer.** A Prisma extension with an AsyncLocalStorage org context auto-scopes 95
  models and throws on an unscoped query in production; a test reads the schema and fails the build if a new
  tenant-owned model is neither scoped nor on a written, reasoned allow-list.
- **Switches, not deploys.** 51 named switches decide what may send and to whom (off / trial / live), so a new rule
  runs silently first and goes live only after its output has been checked.

More detail: [docs/design-decisions.md](docs/design-decisions.md).

## Results

| What | Result | When / how measured |
|---|---|---|
| Alert accuracy | **91.2%** of Sentinel's sent alerts were right (309 of 339) vs **71.3%** of the provider's checked alerts | side-by-side comparison, 28 Sep – 10 Oct 2026 |
| Noise | **6.4 → 1.1** messages per correct alert | same window |
| Backlog | open incidents **32,320 → 2** once every alert had to pass verification | Sep 2026 |
| Data completeness | Found that a GPS-second unique key silently dropped readings; **375,336** November readings (~10.5%) restored and graded, now guarded nightly | 30 Nov 2026 |
| Scale of grading | **3.58M** historical readings graded, 0.37% rejected | history backfill |
| Risk model | on rentals it never saw, separates damaged rentals at AUC **0.641** vs 0.606 for the previous model; the top fifth of scores were damaged **1.61×** as often as a same-length rental, the bottom fifth **0.55×** | fitted on rentals before 1 Jul 2025, tested on the 2,230 after; AUC ranked within the same rental length |

**Codebase** (1 Dec 2026): 3 Next.js apps · 5 workers · 15 packages · 146 Prisma models · 161 migrations · 300 API
routes · 162 pages · **8,084 tests** in 671 files · ~424K lines of TypeScript · 2,061 commits.

## Stack

TypeScript · Next.js 15 (App Router) · React · Prisma · PostgreSQL · pnpm / Turborepo · Vitest · Playwright · Docker ·
Railway · Claude API (behind switches) · OpenStreetMap

## Demo in this repo

[`demo/`](demo) is a clean-room, dependency-free re-implementation of two ideas from Sentinel, written for this case
study on synthetic data:

1. **A GPS reading validator** — 12 checks, a TRUSTED / DEGRADED / REJECTED grade with reasons, and the two-clock rule.
2. **A completeness check** — why a "one reading per device per GPS second" key loses data, and the composite key that
   fixed it.

```bash
cd demo
node --test        # Node 22.6+ runs the TypeScript directly; no install needed
```

## My role

Sole engineer: requirements with the operations, sales and maintenance teams, architecture, code, tests, deployment,
and — since October 2026 — daily operation as the company's risk manager and owner of alert correctness. Built with
Claude Code as an AI pair programmer, with tests, type checks and data audits as the gate for every change.

---

Hamza Alaedi · [LinkedIn](https://www.linkedin.com/in/hamza-alaedi) · [GitHub](https://github.com/hamza-alaedi)
