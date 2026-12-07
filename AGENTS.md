---
description: Core engineering, architecture, tech stack, security, and git workflow rules for the Conversational Data Analyst project.
---

# Project Engineering Rules

Follow these rules strictly across all frontend, backend, database, and documentation work in this repository. Refer to `project.md` for full functional requirements.

## 1. Decision-Making & Collaboration
- **Ask Before Architectural Decisions**: Never silently make significant architectural choices (e.g., choosing libraries, database query builders/ORMs, LLM providers, folder topology, auth/security strategies, or major schema changes). Present concise options with a recommendation and wait for user approval before implementing.
- **Clarify Missing Details**: If requirements or implementation details are ambiguous or missing, ask before writing code.

## 2. Git Workflow
- **Branch Per Increment**: Always create a new, descriptively named branch (e.g., `feat/database-seed`, `feat/backend-api`, `feat/frontend-chat-ui`, `docs/deployment`) before making incremental changes.
- **Merge Cleanly**: Verify builds and tests pass on the branch before merging into the default branch (`main`).
- **Clear Commit History**: Keep commits focused, logical, and cleanly written.

## 3. Mandatory Technology Stack
- **Language**: Use **TypeScript** with strict type checking (`strict: true`) for both frontend and backend. Avoid `any` unless strictly justified and documented.
- **Architecture & Layout**: npm workspaces monorepo with `shared/` (shared TypeScript contracts), `backend/` (Express + Knex.js), and `frontend/` (Vite + React + Tailwind + Redux Toolkit + Redux-Saga + Recharts).
- **Frontend**:
  - Build tool: **Vite**
  - UI framework: **React** (functional components and hooks)
  - Styling: **Tailwind CSS** — follow Tailwind's utility-first design philosophy (design tokens, consistent spacing/typography scale, responsive utilities, accessible contrast, clean component composition; avoid ad-hoc inline styles or bloated custom CSS files).
  - State Management: **Redux** (`@reduxjs/toolkit`) with **Redux-Saga** for async side effects (API calls, chat query lifecycle, copy actions, error handling).
  - Charting: **Recharts** for bar and line visualisations with export/copy support.
- **Backend**:
  - Runtime & Framework: **Node.js** + **TypeScript** + **Express**.
  - Data Layer: **Knex.js** with `better-sqlite3` (development) and `pg` (production) sharing one migration and seed codebase.
  - AI Engine: Hybrid — optional LLM provider (OpenAI / Gemini) with a deterministic SQL fallback engine when no API key is configured.
  - Maintain clear separation between frontend and backend (independent build/start scripts and structured REST API contracts).

## 4. Database & Environment Strategy
- **Zero-Dependency Local Dev**: Local development must run without requiring an external third-party database server running in the background — use **SQLite** in development.
- **Production PostgreSQL Readiness**: Design schema, migrations, queries, and connection configuration so switching to **PostgreSQL** in production requires configuration/environment changes rather than rewriting business logic.
- **Environment Configuration**: Keep `.env.example` updated with ready-to-use, clearly documented environment variables for both SQLite (dev) and PostgreSQL (prod).
- **Seed Data**: Maintain deterministic, realistic sample banking datasets (branches & customers, onboarding applications, and transactions) runnable via a single seed command.

## 5. Security & Safe Database Access
- **Never Execute Unrestricted SQL**: Any AI-generated or dynamically constructed SQL must pass strict validation before execution:
  - Allow read-only `SELECT` queries only (block `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `PRAGMA`, `ATTACH`, multi-statement queries, etc.).
  - Enforce table/column allowlists against the known banking schema.
  - Enforce row limits (e.g., `LIMIT`) and execution timeouts.
  - Use parameterized queries wherever user input is bound.
- **Input Validation & Structured Responses**: Validate all incoming API payloads (e.g., with Zod), return consistent structured JSON envelopes (success/error), and never leak raw stack traces or internal DB details to the client.

## 6. Code Quality, Testing & Documentation
- Keep modules small, focused, and easy to read.
- Write meaningful automated tests covering critical logic (especially SQL safety validation, query/API behavior, and core state/UI logic).
- Keep `README.md` (including natural-language test queries and AI usage disclosure) and `deployment.md` accurate and up to date with every major change.
