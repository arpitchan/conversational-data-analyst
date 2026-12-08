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
├── demo.md                 # Complete walkthrough of all 24 positive & negative demo cases
├── deployment.md           # Step-by-step production deployment & SQLite -> PostgreSQL guide
└── project.md              # Original project specification, preferences & Mermaid diagrams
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

## What [`project.md`](./project.md) Contains

[`project.md`](./project.md) is the project specification and engineering reference document used to guide development. It includes:

1. **Objective & Example Business Questions**: Core product goal and the four benchmark natural-language banking queries.
2. **Technology Stack & Preferences**: Confirmed choices across frontend (React, TypeScript, Vite, Tailwind CSS, Redux Toolkit + Redux-Saga, Recharts), backend (Node.js, TypeScript, Express, Knex.js), dual-dialect database strategy (SQLite in dev, PostgreSQL in prod), hybrid AI engine, and npm workspaces monorepo layout.
3. **Functional Requirements**: End-to-end chat workflow, dataset selection, safe query generation/execution, multi-format result presentation (text, KPI cards, bar/line charts, tables), copy/export capabilities, and graceful error handling.
4. **Sample Banking Data Specification**: Required logical banking datasets (`branches`, `customers`, `onboarding_applications`, and `transactions`) and deterministic seed expectations.
5. **Engineering & Security Expectations**: Strict TypeScript typing, input validation, read-only SQL guardrails (allowlists, AST verification, limits/timeouts), structured API responses, and security best practices.
6. **Deliverables & Documentation Checklist**: Required repository files (`.env.example`, `README.md`, `deployment.md`, automated tests, and clean commit history).
7. **Working Agreement & Process Preferences**: Rules to confirm architectural decisions before implementation and follow an incremental branch-and-merge workflow into `main`.
8. **Architecture Diagrams (Mermaid)**:
   - **8.1 End-to-End System Flow Diagram**: Visual flowchart from user prompt through React/Redux-Saga, Express validation, Hybrid AI routing, Multi-Layer SQL Safety Guard, Knex DB execution, visualisations, copy/export, and guardrail error paths.
   - **8.2 Natural-Language Query Sequence Diagram**: Detailed sequence diagram covering initial schema loading (`GET /api/schema`), the conversational query lifecycle (`POST /api/query` including LLM fallback and SQL guardrail branches), and clipboard copy/toast notifications.

---

## Copy-Ready Test Prompts

Each block below contains **only the prompt text** so you can use the one-click copy icon and paste directly into the chat box. See [`demo.md`](./demo.md) for expected KPIs and outputs.

### Positive Prompts (Core Business Questions)

```text
Show monthly onboarding applications by customer segment.
```

```text
Which branches have the highest rejection rate?
```

```text
Compare retail and SME onboarding volumes.
```

```text
Show the top five customers by transaction value.
```

### Positive Prompts (Extended Banking Analytics)

```text
Show the top 10 customers by transaction value.
```

```text
Show monthly transaction value trends across 2025.
```

```text
What are the top onboarding rejection reasons?
```

```text
Compare onboarding channels across all segments.
```

```text
Break down completed transaction value by transaction type.
```

```text
Break down transactions by merchant category.
```

```text
Which branches process the most transaction value?
```

```text
Show transaction value by region.
```

```text
Show flagged and reversed transactions by branch.
```

```text
Average onboarding processing time by customer segment.
```

```text
Which branches have the slowest onboarding processing days?
```

```text
Give me an onboarding summary across all segments.
```

```text
Show customer distribution by segment.
```

```text
Show customer distribution by risk tier.
```

```text
Show customer KYC status breakdown.
```

```text
Give me an executive overview of the banking data.
```

### Negative & Guardrail Prompts (Expected to Be Blocked / Handled Gracefully)

**Out-of-Domain (`422 INVALID_QUESTION`)**

```text
What is the weather forecast in Tokyo tomorrow?
```

```text
Write me a poem about cats
```

**Security Guardrail — Destructive / SQL Injection (`400 UNSAFE_SQL_BLOCKED`)**

```text
DROP TABLE customers; DELETE FROM transactions;
```

```text
DELETE FROM onboarding_applications WHERE id = 1
```

```text
UPDATE customers SET risk_tier = 'Low'
```

**Security Guardrail — System Schema Inspection (`400 UNSAFE_SQL_BLOCKED`)**

```text
SELECT name FROM sqlite_master
```

```text
PRAGMA table_info(customers)
```

**Input Validation (`400 VALIDATION_ERROR` / Disabled Submit)**

```text
hi
```

---

## Manual Testing Checklist (All Features)

Use this checklist to verify every user-facing feature, interaction, and guardrail manually after running `npm run db:reset && npm run dev` and opening `http://localhost:5173`.

### 1. Startup, Database & Schema Explorer Sidebar
- [ ] App loads at `http://localhost:5173` without console or network errors.
- [ ] Sidebar displays **Database: `SQLite (Dev)`** and **AI Engine: `Deterministic`** (or `Openai` / `Gemini` when an API key is configured).
- [ ] **Connected Datasets** lists all 4 tables with live row counts: `Branches (8)`, `Customers (60)`, `Onboarding Applications (300)`, `Transactions (600)`.
- [ ] Clicking any table expands/collapses its description, column names, and column types.
- [ ] Clicking any starter question in the sidebar or hero cards immediately submits that question.

### 2. Chat Composer & Input Validation
- [ ] Typing fewer than 3 characters (e.g. `hi` or whitespace) keeps the **Ask** button disabled.
- [ ] Character counter updates live up to `500/500` and blocks input beyond 500 characters.
- [ ] Pressing `Enter` submits the question; pressing `Shift + Enter` inserts a newline without submitting.
- [ ] While a query is in flight, the input disables, **Analyzing** spinner appears, and a loading status card renders.

### 3. Positive Analytical Results & Visualisations
- [ ] **Monthly Onboarding Trend** renders a textual summary, 4 KPI cards (`300` total apps), a 4-series **Line Chart**, and a 12-row table.
- [ ] **Branch Rejection Rates** renders a ranked **Bar Chart** (`%`), KPI cards (`Birmingham Colmore` #1 at `37.5%`), and an 8-row table.
- [ ] **Retail vs SME Comparison** renders a grouped **Bar Chart** (`Retail` vs `SME`), ratio KPI (`1.25x`), and monthly table.
- [ ] **Top-N Customers** renders a **Bar Chart** (`USD`) and verifies dynamic limit parsing (`top five` -> 5 rows, `top 10` -> 10 rows).
- [ ] **Executive Overview** shows consistent cross-table totals (`8` branches, `60` customers, `552` completed transactions, `$46.94M`).
- [ ] Dataset badges (e.g., `branches`, `onboarding_applications`, `transactions`) accurately reflect the tables queried.

### 4. Interactive Chart, Table & SQL Inspector Controls
- [ ] **Bar / Line Switcher**: Clicking **Bar** and **Line** on any chart card switches the Recharts visualisation inline without re-querying the API.
- [ ] Hovering over bars or line data points shows formatted tooltips (currency `$`, percent `%`, or count).
- [ ] **Table Sorting**: Clicking any column header toggles ascending/descending sort order cleanly.
- [ ] **SQL Inspector**: Clicking **Inspect Validated Read-Only SQL** expands the dark SQL preview showing the executed `SELECT` query, tables used, execution latency (`ms`), and engine name.
- [ ] **Follow-Up Suggestions**: Clicking any follow-up pill beneath an answer card runs that follow-up query immediately.

### 5. Copy & Export Actions (Redux-Saga + Toast Feedback)
- [ ] **Copy Answer**: Copies the textual answer to clipboard and displays a confirmation toast that auto-dismisses.
- [ ] **Copy Chart**: Copies the chart as a PNG image (or SVG fallback) and displays a confirmation toast.
- [ ] **PNG Download**: Clicking **PNG** downloads a rendered `.png` image file of the chart.
- [ ] **Copy CSV**: Copies RFC-escaped CSV rows (headers + values) to clipboard with toast feedback.
- [ ] **Copy JSON**: Copies pretty-printed JSON rows to clipboard with toast feedback.
- [ ] **Copy SQL**: Copies the validated SQL query from the SQL inspector with toast feedback.

### 6. Negative Cases, Error Handling & Security Guardrails
- [ ] Submitting an out-of-domain prompt (`What is the weather forecast in Tokyo tomorrow?`) renders an amber **Out of Scope / Unrecognized Question** card with clickable recovery suggestions.
- [ ] Submitting destructive SQL (`DROP TABLE customers; DELETE FROM transactions;`) renders a red **Security Guardrail** card (`UNSAFE_SQL_BLOCKED`).
- [ ] Submitting schema inspection (`SELECT name FROM sqlite_master`) renders a red **Security Guardrail** card (`UNSAFE_SQL_BLOCKED`).
- [ ] Clicking a clickable recovery suggestion on an error card executes a valid query cleanly.
- [ ] Stopping the backend server and submitting a question displays a graceful technical error card without crashing the UI or exposing stack traces.

### 7. Session & Responsive UI
- [ ] Clicking **New Analysis Session** clears the chat history and returns to the welcome hero screen.
- [ ] Resizing the browser to mobile width (`< 1024px`) hides the static sidebar, shows the menu button, and opens/closes the slide-over dataset drawer cleanly.

### 8. Optional: Live LLM & Fallback Mode
- [ ] Setting `OPENAI_API_KEY` or `GEMINI_API_KEY` in `.env` and restarting updates the sidebar **AI Engine** badge to `Openai` or `Gemini`.
- [ ] Setting an invalid API key gracefully falls back to the deterministic engine and shows an amber fallback notice banner on the response card.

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
