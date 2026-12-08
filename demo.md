# Demo Walkthrough Guide — Conversational Data Analyst

This guide provides a complete, step-by-step demo script covering **every analytical case, UI feature, error state, and security guardrail** supported by the application using the deterministic banking seed dataset (no external database or LLM API key required).

---

## 0. Starting the Demo Locally

```bash
# 1. Seed the local SQLite database (8 branches, 60 customers, 300 applications, 600 transactions)
npm run db:reset

# 2. Start both Backend (port 4000) and Frontend (port 5173)
npm run dev
```

Open **`http://localhost:5173`** in your browser.
In the left sidebar, confirm the status badges display:
- **Database**: `SQLite (Dev)`
- **AI Engine**: `Deterministic` (or `Openai` / `Gemini` if an API key is configured in `.env`)
- **Connected Datasets**: `Branches (8)`, `Customers (60)`, `Onboarding Applications (300)`, `Transactions (600)`

---

## 1. Core Business Scenarios (Flagship Cases)

### Case 1 — Monthly Onboarding Applications by Customer Segment
- **Prompt**: `Show monthly onboarding applications by customer segment.`
- **Datasets Used**: `onboarding_applications`
- **Default Visualisation**: Multi-series **Line Chart** (`Retail`, `SME`, `Corporate`, `Wealth`) + 12-row Table
- **Expected KPIs**:
  - Total Applications: `300`
  - Leading Segment: `Retail (142)`
  - Peak Month: `2025-10` (30 applications)
  - Monthly Average: `25.0`
- **Expected Summary**: *"Across 12 months, the bank received 300 onboarding applications (averaging 25.0 per month). Retail led overall demand with 142 applications (47.3% share), followed by SME (114). Monthly volume peaked in 2025-10 with 30 applications."*
- **What to Demo**: Toggle the chart between **Line** and **Bar**, click **Copy Chart**, and open **Inspect Validated Read-Only SQL**.

### Case 2 — Branches with Highest Rejection Rate
- **Prompt**: `Which branches have the highest rejection rate?`
- **Datasets Used**: `onboarding_applications`, `branches`
- **Default Visualisation**: Ranked **Bar Chart** (%) + 8-row Table
- **Expected KPIs**:
  - Highest Rejection Rate: `37.5%` (`Birmingham Colmore`)
  - Network Rejection Rate: `24.7%`
  - Lowest Rejection Rate: `15.8%` (`Glasgow Buchanan`)
  - Total Rejected: `74`
- **Expected Summary**: *"Birmingham Colmore has the highest onboarding rejection rate at 37.5% (15 rejected out of 40 applications), followed by Manchester Deansgate at 35.3%. Across the entire 8-branch network, the average rejection rate is 24.7%, with Glasgow Buchanan achieving the lowest rate at 15.8%."*
- **What to Demo**: Click column headers in the table (`Approved`, `Total Apps`) to demonstrate client-side sorting, and click **Copy CSV**.

### Case 3 — Compare Retail and SME Onboarding Volumes
- **Prompt**: `Compare retail and SME onboarding volumes.`
- **Datasets Used**: `onboarding_applications`
- **Default Visualisation**: Grouped **Bar Chart** (`Retail` vs `SME` per month) + 12-row Table
- **Expected KPIs**:
  - Retail Volume: `142` (`64.1%` approval rate)
  - SME Volume: `114` (`56.1%` approval rate)
  - Retail / SME Ratio: `1.25x` (`+28` net difference)
  - Combined Volume: `256`
- **Expected Summary**: *"Retail onboarding volume totaled 142 applications compared to 114 for SME (Retail leads by 28 applications, a 1.25x Retail-to-SME ratio). Retail achieved a 64.1% approval rate versus 56.1% for SME."*

### Case 4 — Top Five Customers by Transaction Value
- **Prompt**: `Show the top five customers by transaction value.`
- **Datasets Used**: `transactions`, `customers`, `branches`
- **Default Visualisation**: **Bar Chart** (USD) + 5-row Table
- **Expected KPIs**:
  - #1 Customer Value: `$6.61M` (`Atlas Cloud & Telecom Systems`)
  - Top 5 Combined Value: `$21.06M`
  - Total Transactions: `83`
  - Avg Transaction Size: `$253,690`
- **Expected Summary**: *"Atlas Cloud & Telecom Systems (Corporate) ranks #1 by completed transaction value at $6.61M across 26 transactions. Together, the top 5 customers generated $21.06M across 83 completed transactions (averaging $253,690 per transaction)."*
- **What to Demo**: Click **Copy Answer** and **Copy JSON** to showcase clipboard toast notifications via Redux-Saga.

---

## 2. Extended Analytical Cases

### Onboarding & SLA Analytics

| # | Natural-Language Prompt | Tables Used | Chart / Rows | Expected Key Result |
| :-: | :--- | :--- | :--- | :--- |
| **5** | `What are the top onboarding rejection reasons?` | `onboarding_applications` | Bar / 6 rows | Leading cause: `"Sanctions / PEP Screening Flag"` — 16 of 74 rejections (`21.6%`) |
| **6** | `Compare onboarding channels across all segments.` | `onboarding_applications` | Bar / 4 rows | `Web Portal` leads with 111 applications (`37.0%` share, `57.7%` approval rate) |
| **7** | `Average onboarding processing time by customer segment.` | `onboarding_applications` | Bar / 4 rows | Slowest: `Wealth` (`14.7 days`); Fastest: `Retail` (`3.0 days`) |
| **8** | `Which branches have the slowest onboarding processing days?` | `onboarding_applications`, `branches` | Bar / 8 rows | Slowest: `London Canary Wharf` (`8.1 days`); Fastest: `Cardiff Bay` (`6.2 days`) |
| **9** | `Give me an onboarding summary across all segments.` | `onboarding_applications` | Bar / 4 rows | `300` total apps: `187` approved (`62.3%`), `74` rejected; `Retail` leads (`142`) |

### Transaction & Revenue Analytics

| # | Natural-Language Prompt | Tables Used | Chart / Rows | Expected Key Result |
| :-: | :--- | :--- | :--- | :--- |
| **10** | `Show the top 10 customers by transaction value.` | `transactions`, `customers`, `branches` | Bar / 10 rows | Demonstrates dynamic `LIMIT ?` extraction (`top 10` -> `$33.64M` across 141 txns) |
| **11** | `Show monthly transaction value trends across 2025.` | `transactions` | Line / 12 rows | `$46.94M` across 552 completed payments; peaks in `2025-11` (`$5.35M`) |
| **12** | `Break down completed transaction value by transaction type.` | `transactions` | Bar / 6 rows | `Wire Transfer` leads with `$22.51M` (`48.0%` of total, 169 txns) |
| **13** | `Break down transactions by merchant category.` | `transactions` | Bar / 8 rows | `Retail Commerce` leads with `$9.25M` (`19.7%` of total, 89 txns) |
| **14** | `Which branches process the most transaction value?` | `transactions`, `branches` | Bar / 8 rows | `London Canary Wharf` leads with `$9.02M` across 133 txns |
| **15** | `Show transaction value by region.` | `transactions`, `branches` | Bar / 7 rows | `Scotland` leads all regions with `$9.31M` across 102 txns |
| **16** | `Show flagged and reversed transactions by branch.` | `transactions`, `branches` | Bar / 8 rows | `34` flagged + `14` reversed = `$3.96M` exposure; `Birmingham Colmore` highest (`$1.27M`) |

### Customer, Compliance & Executive Overview

| # | Natural-Language Prompt | Tables Used | Chart / Rows | Expected Key Result |
| :-: | :--- | :--- | :--- | :--- |
| **17** | `Show customer distribution by segment.` | `customers` | Bar / 4 rows | `60` active customers; `Retail` largest (`24` customers, `40.0%`) |
| **18** | `Show customer distribution by risk tier.` | `customers` | Bar / 3 rows | `Low` risk tier largest (`44` customers, `73.3%`) |
| **19** | `Show customer KYC status breakdown.` | `customers` | Bar / 3 rows | `Verified` largest (`46` customers, `76.7%`) |
| **20** | `Give me an executive overview of the banking data.` | `branches`, `customers`, `transactions` | Bar / 8 rows | `8` branches, `60` customers, `552` completed txns, `$46.94M` settled value |

---

## 3. Error Handling, Validation & Security Guardrail Cases

These cases demonstrate graceful handling of invalid input and strict SQL safety enforcement.

### Case 21 — Out-of-Domain Question
- **Prompt**: `What is the weather forecast in Tokyo tomorrow?`
- **Expected HTTP / Code**: `422 Unprocessable Entity` (`INVALID_QUESTION`)
- **UI Behaviour**: Renders an amber **Out of Scope / Unrecognized Question** alert card explaining the supported banking datasets, with 4 clickable banking recovery question chips.

### Case 22 — Destructive / SQL Injection Prompt
- **Prompt**: `DROP TABLE customers; DELETE FROM transactions;`
- **Expected HTTP / Code**: `400 Bad Request` (`UNSAFE_SQL_BLOCKED`)
- **UI Behaviour**: Renders a red **Security Guardrail** card confirming destructive/administrative queries are blocked and read-only enforcement is active.

### Case 23 — System Catalog / Schema Inspection Attempt
- **Prompt**: `SELECT name FROM sqlite_master`
- **Expected HTTP / Code**: `400 Bad Request` (`UNSAFE_SQL_BLOCKED`)
- **UI Behaviour**: Blocked immediately before execution; internal SQLite/PostgreSQL metadata tables are never exposed.

### Case 24 — Input Validation (Too Short / Empty)
- **UI Behaviour**: The **Ask** button stays disabled until at least 3 non-whitespace characters are typed (and capped at 500 characters).
- **API Direct Check**: Sending `{"question": "hi"}` to `POST /api/query` returns `400 Bad Request` (`VALIDATION_ERROR`) from Zod validation without leaking stack traces.

---

## 4. UI & Export Feature Checklist (Live Demo Flow)

During a live walkthrough, highlight these interactive touches:
1. **Schema Explorer Sidebar**: Click any of the 4 tables (`Branches`, `Customers`, `Onboarding Applications`, `Transactions`) to expand column names, data types, and live row counts.
2. **Chart Type Switcher**: Toggle any chart between **Bar** and **Line** inline without re-querying the database.
3. **Copy & Download Actions** (powered by Redux-Saga + toast feedback):
   - **Copy Answer** (copies textual executive insight)
   - **Copy Chart** (copies Recharts graphic as PNG image to clipboard, with SVG fallback) + **PNG** download button
   - **Copy CSV** & **Copy JSON** (exports table rows cleanly with proper CSV escaping)
   - **Inspect Validated Read-Only SQL** -> **Copy SQL** (shows tables used, query latency in ms, and engine used)
4. **Follow-Up Chips**: Click any chip under an answer card to trigger the next analysis seamlessly.
5. **New Analysis Session**: Click **New Analysis Session** in the sidebar to reset the conversation cleanly.

---

## 5. Optional: Demoing Live LLM Mode (OpenAI or Gemini)

To demonstrate arbitrary ad-hoc questions beyond the built-in deterministic intents:
1. Copy `.env.example` to `.env` and add either `OPENAI_API_KEY=...` or `GEMINI_API_KEY=...` (keep `AI_PROVIDER=auto`).
2. Restart `npm run dev` — the sidebar **AI Engine** badge updates to `Openai` or `Gemini`.
3. Try open-ended multi-filter questions such as:
   - `Show total Wire Transfer value in Scotland for Corporate customers in Q4 2025.`
   - `Which branch managers oversee branches with more than 10 rejected applications?`
4. Notice that LLM-generated SQL still passes through `sqlGuard.ts` (read-only AST check, table/column allowlists, `LIMIT` clamping), and if the API key is invalid or unreachable, the app automatically falls back to the deterministic engine with an amber notice banner.

---

## 6. Optional: API Smoke Demo via `curl`

With `npm run dev` running, you can also demonstrate the REST contract directly from a terminal:

```bash
# Health check
curl -s http://localhost:4000/api/health | jq

# Schema metadata + live row counts
curl -s http://localhost:4000/api/schema | jq '.data.tables[] | {name, rowCount}'

# Valid natural-language query
curl -s -X POST http://localhost:4000/api/query \
  -H "Content-Type: application/json" \
  -d '{"question":"Which branches have the highest rejection rate?"}' | jq '.data | {answerText, datasetsUsed, rowCount, executionTimeMs}'

# Security guardrail test (HTTP 400 UNSAFE_SQL_BLOCKED)
curl -i -s -X POST http://localhost:4000/api/query \
  -H "Content-Type: application/json" \
  -d '{"question":"DROP TABLE customers"}'
```
