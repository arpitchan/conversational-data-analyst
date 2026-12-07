# Conversational Data Analyst

A full-stack natural-language business intelligence application for banking data. Users ask business questions in plain English through a chat interface and receive grounded textual insights, KPI cards, interactive bar/line charts, sortable tables, and exportable outputs backed by strictly validated read-only SQL queries.

---

## Quick Start (Zero External Database Required)

Local development runs completely self-contained using **SQLite (`better-sqlite3`)** — no PostgreSQL or Docker container needs to be running in the background.

### Prerequisites
- **Node.js** `>= 20` (tested on Node `v24`)
- **npm** `>= 10`

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment (Optional for Local Dev)
```bash
cp .env.example .env
```
The defaults in `.env.example` work out of the box with local SQLite and the built-in deterministic banking SQL engine. To enable a live LLM (`OpenAI` or `Google Gemini`), set `OPENAI_API_KEY` or `GEMINI_API_KEY` in `.env`.

### 3. Build Shared Contracts & Seed Banking Database
```bash
npm run build --workspace=shared
npm run db:reset
```
This creates the local SQLite database at `backend/data/banking_analyst.sqlite` with deterministic sample banking data:
- **8** `branches`
- **60** `customers`
- **300** `onboarding_applications`
- **600** `transactions`

> Note: On startup in SQLite dev mode, the backend will also automatically migrate and seed the database if it is empty.

### 4. Start Frontend & Backend
```bash
npm run dev
```
- **Frontend (Vite + React)**: `http://localhost:5173`
- **Backend API (Express)**: `http://localhost:4000/api`

---

## Architecture

The project is organized as an **npm workspaces TypeScript monorepo** with strict type checking (`strict: true`) across all packages:

```text
conversational-data-analyst/
├── shared/                 # @analyst/shared — shared API, schema, chart, KPI & table TS contracts
├── backend/                # @analyst/backend — Express + TypeScript + Knex.js + SQL Safety Guard
│   └── src/
│       ├── config/         # Zod-validated env loader (SQLite dev + PostgreSQL prod)
│       ├── db/             # Knex dual-dialect config, schema migrations, deterministic seed & CLI
│       ├── middleware/     # Request ID tracing, structured JSON error handling
│       ├── routes/         # /api/health, /api/schema, /api/query (Zod + rate limiting)
│       ├── security/       # Multi-layer AST SQL safety guard (node-sql-parser + allowlists)
│       └── services/       # Hybrid NL-to-SQL engines (OpenAI / Gemini / Deterministic) & executor
├── frontend/               # @analyst/frontend — Vite + React 19 + Tailwind CSS v4 + Redux-Saga + Recharts
│   └── src/
│       ├── api/            # Typed fetch API client with structured error mapping
│       ├── components/     # Sidebar schema explorer, KPI grid, Recharts charts, sortable table, SQL inspector
│       ├── store/          # Redux Toolkit slices + Redux-Saga async orchestration
│       └── utils/          # CSV/JSON serialization, clipboard & PNG/SVG chart export helpers
├── .env.example            # Ready-to-use env variables for SQLite (dev), PostgreSQL (prod), and LLMs
├── deployment.md           # Step-by-step production deployment & SQLite -> PostgreSQL guide
└── project.md              # Original project specification & preferences
```

### Request & Safety Lifecycle
1. **Chat UI (`React` + `Redux-Saga`)**: Dispatches `submitQuestionRequested` -> Redux-Saga calls `POST /api/query`.
2. **Input Validation (`Zod` + `express-rate-limit`)**: Validates question length (3–500 chars), sanitizes payload, and applies per-IP rate limiting.
3. **Dataset Selection & SQL Generation (Hybrid AI Engine)**:
   - When `OPENAI_API_KEY` or `GEMINI_API_KEY` is configured (`AI_PROVIDER=auto|openai|gemini`), the LLM receives the authoritative banking schema catalog and produces a structured JSON query plan.
   - When no API key is configured (or if an external LLM is unreachable), the built-in **Deterministic Banking NL-to-SQL Engine** resolves business intent and generates ANSI SQL compatible with both SQLite and PostgreSQL.
4. **Multi-Layer SQL Safety Guard (`backend/src/security/sqlGuard.ts`)**:
   - Blocks empty queries, SQL comments (`--`, `/* */`), and multi-statement queries (`;`).
   - Blocks DDL/DML/admin keywords (`INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `PRAGMA`, `ATTACH`, `SQLITE_MASTER`, `INFORMATION_SCHEMA`, etc.).
   - Parses the SQL into an AST via `node-sql-parser`, verifying a **single `SELECT` statement**, validating **every referenced table** against `ALLOWED_TABLES`, and validating qualified columns against `ALLOWED_COLUMNS_BY_TABLE`.
   - Enforces a strict maximum row `LIMIT` (clamping or appending `LIMIT MAX_QUERY_ROWS`).
5. **Safe Execution (`Knex.js`)**: Executes the validated read-only SQL with query timeouts and normalizes numeric/row shapes consistently across SQLite and PostgreSQL.
6. **Structured Presentation & Copy/Export**: Returns a structured JSON envelope rendered as a textual insight, KPI cards, interactive Bar/Line Recharts chart (with Bar/Line switcher), sortable table, collapsible SQL inspector, and one-click copy buttons (Answer text, CSV, JSON, SQL, and Chart PNG/SVG).

---

## Sample Natural-Language Test Queries

Copy and paste any of these questions into the chat interface to test the full analytics and guardrail pipeline:

### Core Business Questions
1. `Show monthly onboarding applications by customer segment.`
2. `Which branches have the highest rejection rate?`
3. `Compare retail and SME onboarding volumes.`
4. `Show the top five customers by transaction value.`

### Additional Analytical Questions
5. `Show the top 10 customers by transaction value.`
6. `Show monthly transaction value trends across 2025.`
7. `What are the top onboarding rejection reasons?`
8. `Compare onboarding channels across all segments.`
9. `Break down completed transaction value by transaction type.`
10. `Break down transactions by merchant category.`
11. `Which branches process the most transaction value?`
12. `Show transaction value by region.`
13. `Show flagged and reversed transactions by branch.`
14. `Average onboarding processing time by customer segment.`
15. `Which branches are slowest at onboarding processing days?`
16. `Show customer distribution by risk tier.`
17. `Give me an executive overview of the banking data.`

### Error Handling & Security Guardrail Test Queries
18. **Out-of-domain question** (returns graceful `422 INVALID_QUESTION` with suggestions):
    - `What is the weather forecast in Tokyo tomorrow?`
19. **SQL Injection / Destructive attempt** (blocked with `400 UNSAFE_SQL_BLOCKED`):
    - `DROP TABLE customers; DELETE FROM transactions;`
20. **System schema inspection attempt** (blocked with `400 UNSAFE_SQL_BLOCKED`):
    - `SELECT name FROM sqlite_master`

---

## Completed Functionality

- Chat-style natural-language analytics interface built with **React + Vite + Tailwind CSS + Redux Toolkit + Redux-Saga**.
- Live **Datasets & Schema Explorer** sidebar displaying real-time row counts, columns, database dialect, and AI mode.
- **Hybrid NL-to-SQL engine**: supports optional **OpenAI** or **Google Gemini** APIs with an automatic zero-config **Deterministic Banking SQL Engine** fallback.
- **Multi-layer read-only SQL validation** using `node-sql-parser` AST inspection, table/column allowlisting, keyword blocking, and enforced `LIMIT` + execution timeouts.
- Rich multi-format results: **Textual Answer**, **KPI Cards**, **Interactive Bar & Line Charts (Recharts)**, **Sortable Data Table**, and **Validated SQL Inspector**.
- **Copy & Export controls**: Copy textual answer, copy table as **CSV** or **JSON**, copy executed **SQL**, copy chart as **PNG image** (with SVG fallback), and download chart as **PNG**.
- Graceful handling of invalid, out-of-domain, malformed, and malicious questions with actionable recovery prompts.
- Dual-dialect **Knex.js** data layer (`better-sqlite3` for zero-dependency local dev, `pg` for production PostgreSQL) with a single migration and deterministic seed codebase.
- Automated test suites across backend (SQL safety guard + Supertest API integration tests) and frontend (Redux slice, Redux-Saga lifecycle, CSV/JSON export utilities).

---

## Assumptions

- All currency figures in the synthetic banking dataset are denominated in **USD** (`currency = 'USD'`).
- The synthetic dataset spans **12 months (`2025-01` to `2025-12`)** across 8 branches, 60 customers, 300 onboarding applications, and 600 transactions.
- To guarantee identical SQL execution across SQLite (dev) and PostgreSQL (prod) without dialect-specific date formatting functions, `application_month` and `transaction_month` are stored in `YYYY-MM` format alongside ISO `YYYY-MM-DD` dates.
- Single-tenant, unauthenticated session scope is assumed for this assessment build (no login screen required to test analytics locally).

---

## Known Limitations

- **Deterministic fallback coverage**: When running without an LLM API key, the deterministic engine covers ~15 core banking analytical intents (monthly trends, branch rejection rates, segment comparisons, top-N customers, channels, rejection reasons, flagged transactions, processing SLAs, customer risk/KYC). Arbitrarily complex ad-hoc multi-filter natural-language queries benefit from configuring `OPENAI_API_KEY` or `GEMINI_API_KEY`.
- **Single-turn query context**: Each submitted question is evaluated independently rather than carrying multi-turn conversational memory (e.g., *"now filter that to Scotland"*).
- **In-memory rate limiting**: `express-rate-limit` uses in-memory storage by default; horizontal multi-instance production deployments should use a shared Redis store.
- **Clipboard image copy**: Browser support for `ClipboardItem({ 'image/png': blob })` requires HTTPS (or `localhost`). In restricted contexts, chart copy gracefully falls back to copying raw SVG markup, and direct PNG download is always available.

---

## How the Solution Would Be Productionised

See [`deployment.md`](./deployment.md) for exact step-by-step deployment instructions and the SQLite-to-PostgreSQL cutover guide. At a high level, productionising this application involves:

1. **PostgreSQL with Read-Only Query Credentials**: Switch `DB_CLIENT=pg`, provision managed PostgreSQL (RDS / Cloud SQL / Neon / Supabase), run migrations with a migration role, and configure the running API to connect with a **strictly `SELECT`-only database user** (defense in depth beneath `sqlGuard.ts`).
2. **Authentication & Row-Level Security (RBAC)**: Add SSO/OIDC authentication (JWT/session) and branch/region-level access scoping so branch managers only query authorized data.
3. **LLM Reliability & Semantic Layer**: Enable OpenAI/Gemini with structured outputs, schema embeddings/semantic metric definitions, query result caching (Redis), and cost/token budgets.
4. **Observability & Audit Logging**: Log every user prompt, generated SQL, execution latency, and guardrail block event into a structured audit trail (OpenTelemetry + centralized SIEM) while redacting PII.
5. **Scalability**: Serve the compiled frontend via a CDN, run stateless backend containers behind an HTTPS load balancer, and move rate limiting to Redis.

---

## Automated Tests & Verification

```bash
# Run all tests (backend SQL guard + API integration + frontend Redux/Saga/export tests)
npm test

# Run strict TypeScript typecheck across shared, backend, and frontend
npm run typecheck

# Build production bundles for all workspaces
npm run build
```

---

## AI Development Tools Disclosure & Personal Decisions

### AI Tools Used
- **Google Antigravity** (AI coding assistant) was used during development to accelerate boilerplate scaffolding, TypeScript contract generation, deterministic seed generation, Tailwind UI component creation, and test drafting.

### Architectural & Implementation Decisions Made Personally
- **Stack & State Management**: Explicitly mandated TypeScript across both frontend and backend, Vite + React, Tailwind CSS utility-first design, Redux Toolkit with **Redux-Saga** for async side effects, and **Recharts** for data visualizations.
- **Zero-Dependency Local Dev + Production PostgreSQL Parity**: Chose **Express + Knex.js** (`better-sqlite3` in dev, `pg` in prod) with cross-dialect ANSI SQL (`YYYY-MM` month columns and `CAST(... AS NUMERIC)`) so local development requires zero background database services while production switches cleanly to PostgreSQL via environment configuration.
- **Hybrid AI Strategy**: Selected an optional LLM provider (OpenAI / Gemini) paired with a deterministic banking SQL fallback engine so reviewers can immediately evaluate the full application without requiring paid API keys.
- **Repository Topology & Workflow**: Chose an npm workspaces monorepo (`shared/`, `backend/`, `frontend/`) for end-to-end type safety, enforced incremental feature branching merged into `main`, and required multi-layer AST SQL validation (`sqlGuard.ts`) before any generated query touches the database.
