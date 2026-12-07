# Project Specification: Conversational Data Analyst

> Reference and preference document for building the **Conversational Data Analyst** full-stack application.

## 1. Objective

Build a functional, production-minded full-stack application where a user can ask business questions in natural language and receive accurate answers and visualisations derived from structured banking data.

### Example Business Questions
- *"Show monthly onboarding applications by customer segment."*
- *"Which branches have the highest rejection rate?"*
- *"Compare retail and SME onboarding volumes."*
- *"Show the top five customers by transaction value."*

---

## 2. Technology Stack & Preferences

### Mandatory & Preferred Stack
- **Frontend**: React + TypeScript + Vite
- **Styling**: Tailwind CSS (following Tailwind's utility-first design philosophy)
- **State Management**: Redux with Redux-Saga
- **Backend**: Node.js + TypeScript + Express + Knex.js
- **Database**:
  - **Development**: SQLite via `better-sqlite3` (zero external background database service required to run locally)
  - **Production**: PostgreSQL via `pg` (production-ready configuration sharing the same Knex migrations and seeds)
  - Both SQLite and PostgreSQL environment variables must be ready-to-use and documented in `.env.example`.
- **Charting Library**: Recharts (React-native, Tailwind-friendly, supports SVG/PNG copy)
- **AI / NL-to-Query Engine**: Hybrid — Optional LLM provider (OpenAI or Gemini via environment configuration) with a smart deterministic SQL & insight fallback engine when no API key is set
- **Repository Structure**: npm workspaces monorepo (`frontend/`, `backend/`, `shared/`)

---

## 3. Functional Requirements

The application must:
1. Provide a **chat-style user interface**.
2. Accept a **natural-language business question**.
3. Determine which **dataset or database table(s)** are relevant to the question.
4. **Generate or construct** an appropriate, safe read-only query.
5. **Execute** the query against the relational database.
6. Present the result using one or more of the following formats:
   - Textual answer
   - Table
   - KPI card
   - Bar chart
   - Line chart
7. Allow the user to **copy** the textual answer, structured data (e.g., CSV/JSON/table), or visualisation output.
8. **Handle invalid questions and technical errors gracefully** with clear, helpful user feedback.

---

## 4. Sample Banking Data

Create realistic, self-contained sample banking datasets (at least two logically distinct datasets; ideally all three):
1. **Customers & Branches** (`branches`, `customers`)
2. **Onboarding Applications** (`onboarding_applications`)
3. **Transactions** (`transactions`)

A reproducible database schema and seed script must be included so local setup works out of the box.

---

## 5. Engineering Expectations

The implementation must demonstrate:
- Strong end-to-end TypeScript usage (strict typing, shared or well-defined API contracts)
- Clear frontend and backend separation
- Modular and maintainable code structure
- Strict input validation (request schemas, query limits, parameter sanitization)
- **Safe database access**: Never allow unrestricted AI-generated SQL to execute without validation and control (e.g., read-only enforcement, table/column allowlisting, AST/statement validation, row limits, query timeouts)
- Proper error handling and structured API responses
- Basic security awareness (CORS, security headers, rate limiting, no SQL injection, no sensitive data leaks)
- Sensible, reviewed use of AI-generated code

---

## 6. Deliverables & Documentation

The repository must include:
- Complete source code
- Clear setup instructions
- `.env.example` (including ready-to-use variables for both SQLite dev and PostgreSQL prod)
- Database schema and seed script
- `README.md` covering:
  - Architecture
  - Assumptions
  - Completed functionality
  - Known limitations
  - How the solution would be productionised
  - Sample test queries in natural human language
  - Disclosure of AI development tools used and brief explanation of architectural/implementation decisions made personally
- `deployment.md` covering clear, step-by-step instructions to deploy the project to production and exactly what needs to change (database migration to PostgreSQL, environment variables, build/serving, security hardening, etc.)
- At least one meaningful automated test (and ideally unit + API/security tests)
- Clear, incremental Git commit history

---

## 7. Working Agreement & Process Preferences

- **Ask Before Architectural Decisions**: Whenever an architectural decision or unspecified implementation detail arises, pause and ask the user before implementing.
- **Incremental Branching Workflow**: Always create a new feature/chore branch before each incremental piece of development, verify changes, and merge cleanly back into `main`.
- **Iterative Scope**: Additional implementation details can be confirmed and added incrementally as we build.

---

## 8. Architecture Diagrams

### 8.1 End-to-End System Flow Diagram

```mermaid
flowchart TD
    A["User asks a natural-language business question"] --> B["React Chat UI (Vite + Tailwind CSS)"]
    B --> C["Redux Store & Redux-Saga"]
    C --> D["Express API: POST /api/query"]
    D --> E{"Rate Limit & Zod Validation"}

    E -- "Invalid payload" --> E1["400 VALIDATION_ERROR"]
    E1 --> ERR["ErrorMessageCard with recovery suggestions"]

    E -- "Valid question" --> F{"AI Engine Selection (AI_PROVIDER)"}
    F -- "OpenAI / Gemini key set" --> G["LLM Engine (OpenAI or Gemini)"]
    F -- "No API key or deterministic mode" --> H["Deterministic Banking NL-to-SQL Engine"]

    G -- "Provider error / timeout" --> H
    G -- "Out of banking scope" --> I1["422 INVALID_QUESTION"]
    H -- "Out of banking scope" --> I1
    H -- "Destructive prompt" --> J1["400 UNSAFE_SQL_BLOCKED"]

    G -- "Candidate SQL + Plan" --> J{"Multi-Layer SQL Safety Guard (sqlGuard)"}
    H -- "Candidate SQL + Plan" --> J

    J -- "Blocked: DML/DDL, comments, multi-stmt, unknown table/column" --> J1
    I1 --> ERR
    J1 --> ERR

    J -- "Validated single SELECT + enforced LIMIT" --> K["Knex.js Safe Query Executor (timeout + row normalization)"]
    K --> L[("Database: SQLite (Dev) / PostgreSQL (Prod)")]
    L --> M["Build Structured Response (Answer, KPIs, ChartSpec, TableSpec)"]
    M --> C
    C --> N["AssistantMessageCard (Text, KPI Cards, Recharts Bar/Line, Sortable Table, SQL Inspector)"]
    N --> O["Copy & Export via Redux-Saga (Answer, CSV, JSON, SQL, Chart PNG/SVG)"]
```

### 8.2 Natural-Language Query Sequence Diagram

```mermaid
sequenceDiagram
    actor User
    participant UI as React Chat UI
    participant Saga as Redux Store & Saga
    participant API as Express API
    participant AI as Hybrid AI Engine
    participant Guard as SQL Safety Guard
    participant DB as Knex DB (SQLite / PostgreSQL)

    Note over UI,DB: Initial Workspace Load
    UI->>Saga: dispatch(fetchSchemaRequested)
    Saga->>API: GET /api/schema
    API->>DB: Query table row counts (branches, customers, onboarding_applications, transactions)
    DB-->>API: Row counts & metadata
    API-->>Saga: 200 OK (SchemaOverview)
    Saga-->>UI: Render Connected Datasets Sidebar & Starter Questions

    Note over User,DB: Conversational Query Lifecycle
    User->>UI: Submit natural-language question
    UI->>Saga: dispatch(submitQuestionRequested)
    Saga->>API: POST /api/query { question }
    API->>API: Check rate limit & validate body with Zod

    alt Invalid payload
        API-->>Saga: 400 VALIDATION_ERROR
        Saga-->>UI: Render ErrorMessageCard
    else Valid question
        API->>AI: Resolve datasets & generate read-only SQL plan
        alt Live LLM configured (OpenAI / Gemini)
            AI->>AI: Generate structured JSON query plan (fallback to deterministic on failure)
        else Deterministic mode
            AI->>AI: Match banking intent & build ANSI SQL query
        end

        alt Out-of-domain or unsafe prompt
            AI-->>API: InvalidQuestionError / UnsafeSqlError
            API-->>Saga: 422 INVALID_QUESTION or 400 UNSAFE_SQL_BLOCKED
            Saga-->>UI: Render ErrorMessageCard with clickable suggestions
        else Candidate SQL produced
            API->>Guard: validateAndSanitizeSql(sql, maxRows)
            Guard->>Guard: AST parse (single SELECT), verify table/column allowlists, clamp LIMIT

            alt Unsafe SQL detected
                Guard-->>API: Throw UnsafeSqlError
                API-->>Saga: 400 UNSAFE_SQL_BLOCKED
                Saga-->>UI: Render Security Guardrail card
            else SQL approved
                Guard-->>API: safeSql + tablesUsed
                API->>DB: Execute parameterized read-only SQL with timeout
                DB-->>API: Normalized rows
                API->>API: Assemble textual answer, KPIs, ChartSpec, TableSpec
                API-->>Saga: 200 OK (AnalystQueryResult)
                Saga-->>UI: Render AssistantMessageCard (Answer, KPIs, Recharts, Table, SQL Inspector)
            end
        end
    end

    Note over User,Saga: Copy & Export Flow
    User->>UI: Click Copy Answer / CSV / JSON / SQL / Chart PNG
    UI->>Saga: dispatch(copyOutputRequested)
    Saga->>UI: Write to clipboard & show transient ToastBanner
```
