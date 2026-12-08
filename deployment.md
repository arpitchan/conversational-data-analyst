# Production Deployment Guide

This document details every configuration change and operational step required to deploy **Conversational Data Analyst** to production — specifically transitioning from **local SQLite** to **production PostgreSQL**.

---

## 1. Summary of Required Changes (Development vs Production)

| Area | Local Development (Default) | Production Target | What to Change |
| :--- | :--- | :--- | :--- |
| **Database Engine** | SQLite (`better-sqlite3`, local file) | **PostgreSQL** (`pg`) | Set `DB_CLIENT=pg` and configure `DATABASE_URL` (or `PG_*` vars) + `PG_SSL=true` |
| **Database Credentials** | Local file permissions | Least-privilege PostgreSQL roles | Run migrations as migration user; run API server with a **read-only (`SELECT`)** PostgreSQL user |
| **AI / NL-to-SQL Engine** | `AI_PROVIDER=auto` (deterministic fallback) | `openai` / `gemini` / `auto` | Set `OPENAI_API_KEY` or `GEMINI_API_KEY` in secret manager (or keep `deterministic`) |
| **CORS Origin** | `http://localhost:5173` | Production frontend origin(s) | Set `CORS_ORIGIN=https://analyst.yourdomain.com` |
| **Frontend API URL** | `http://localhost:4000/api` (Vite proxy) | Production API origin or `/api` | Set `VITE_API_BASE_URL=https://api.yourdomain.com/api` at build time |
| **Runtime Mode** | `tsx watch` / `vite` dev servers | Compiled Node.js + static SPA bundle | Run `npm run build`, serve `backend/dist/index.js` and static `frontend/dist/` |
| **Auto-Seeding** | Auto-seeds empty SQLite on startup | **Disabled for PostgreSQL** | Explicitly run `npm run db:migrate` (and `npm run db:seed` only for staging/demo) |

---

## 2. Provision PostgreSQL & Database Roles

Provision a managed PostgreSQL 15+ instance (AWS RDS, Google Cloud SQL, Azure Flexible Server, Neon, Supabase, or Railway).

Create **two separate roles** for defense in depth (so even if an unexpected query bypassed application-level checks, PostgreSQL itself enforces read-only execution for the API):

```sql
-- 1. Create database
CREATE DATABASE conversational_analyst;

-- 2. Migration role (used ONLY during CI/CD deployments to run schema migrations)
CREATE USER analyst_migrator WITH ENCRYPTED PASSWORD '<STRONG_MIGRATOR_PASSWORD>';
GRANT ALL PRIVILEGES ON DATABASE conversational_analyst TO analyst_migrator;

-- Connect to conversational_analyst, then grant schema creation rights
\c conversational_analyst
GRANT ALL ON SCHEMA public TO analyst_migrator;

-- 3. Read-only runtime role (used by the running Node.js API server)
CREATE USER analyst_readonly WITH ENCRYPTED PASSWORD '<STRONG_READONLY_PASSWORD>';
GRANT CONNECT ON DATABASE conversational_analyst TO analyst_readonly;
GRANT USAGE ON SCHEMA public TO analyst_readonly;
```

After running migrations (Step 4 below), grant read-only table permissions to `analyst_readonly`:

```sql
GRANT SELECT ON TABLE branches, customers, onboarding_applications, transactions TO analyst_readonly;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO analyst_readonly;
```

---

## 3. Configure Production Environment Variables

Never commit `.env` files to Git. Inject these variables via your hosting platform's secret manager (AWS Secrets Manager, GCP Secret Manager, Render/Railway/Fly.io secrets, Kubernetes Secrets).

### Backend Environment Variables
```env
NODE_ENV=production
PORT=4000
CORS_ORIGIN=https://analyst.yourdomain.com

# Switch Knex from SQLite to PostgreSQL
DB_CLIENT=pg
DATABASE_URL=postgresql://analyst_readonly:<STRONG_READONLY_PASSWORD>@<PG_HOST>:5432/conversational_analyst
PG_SSL=true
PG_POOL_MIN=2
PG_POOL_MAX=10

# Query Guardrails
MAX_QUERY_ROWS=200
QUERY_TIMEOUT_MS=5000
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=60

# AI Provider (set one key for live LLM, or use deterministic)
AI_PROVIDER=auto
OPENAI_API_KEY=<OPTIONAL_OPENAI_KEY>
OPENAI_MODEL=gpt-4o-mini
GEMINI_API_KEY=<OPTIONAL_GEMINI_KEY>
GEMINI_MODEL=gemini-3-flash-preview
```

> Note: If your cloud provider supplies individual PostgreSQL credentials instead of a single `DATABASE_URL`, omit `DATABASE_URL` and set `PG_HOST`, `PG_PORT`, `PG_DATABASE`, `PG_USER`, and `PG_PASSWORD`.

### Frontend Build-Time Environment Variable
```env
# Set before running `npm run build --workspace=frontend`
VITE_API_BASE_URL=https://api.yourdomain.com/api
```
*(If serving frontend and backend under the same domain behind Nginx/Cloudflare with `/api/*` proxied to Node.js, set `VITE_API_BASE_URL=/api`.)*

---

## 4. Run Database Migrations (and Optional Demo Seed)

Using the **migrator** connection string (`analyst_migrator`), run migrations once per release in your CI/CD pipeline:

```bash
export DB_CLIENT=pg
export DATABASE_URL="postgresql://analyst_migrator:<STRONG_MIGRATOR_PASSWORD>@<PG_HOST>:5432/conversational_analyst"
export PG_SSL=true

npm ci
npm run build --workspace=shared
npm run db:migrate
```

If deploying a staging or demo environment that needs the synthetic banking dataset:
```bash
npm run db:seed
```
*(Do **not** run `db:seed` or `db:reset` against a production database containing real customer data — `db:seed` truncates and replaces all four tables.)*

---

## 5. Build & Deploy the Backend API

### Build Steps
```bash
npm ci
npm run build --workspace=shared
npm run build --workspace=backend
```

### Start Command
```bash
node backend/dist/index.js
```

### Example Production `Dockerfile` (Backend)
```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci
COPY shared shared
COPY backend backend
RUN npm run build --workspace=shared && npm run build --workspace=backend

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
RUN npm ci --omit=dev --workspace=shared --workspace=backend
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/backend/dist ./backend/dist
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://localhost:4000/api/health || exit 1
CMD ["node", "backend/dist/index.js"]
```

### Hosting Options for Backend
- **Container Platforms**: Render Web Service, Railway, Fly.io, AWS ECS/Fargate, Google Cloud Run.
- **Health Check Endpoint**: Configure load balancer health probes to `GET /api/health` (verifies Express + live PostgreSQL connectivity via `SELECT 1`).

---

## 6. Build & Deploy the Frontend SPA

### Build Steps
```bash
export VITE_API_BASE_URL="https://api.yourdomain.com/api"
npm run build --workspace=shared
npm run build --workspace=frontend
```

Deploy the generated static bundle in `frontend/dist/` to:
- **Vercel / Netlify / Cloudflare Pages**: Set build command to `npm run build --workspace=shared && npm run build --workspace=frontend`, output directory to `frontend/dist`, and add SPA fallback rewrite (`/* -> /index.html`).
- **Nginx / S3 + CloudFront**: Serve `frontend/dist/` over HTTPS with `try_files $uri /index.html;` and cache immutable `/assets/*` files.

---

## 7. Production Security & Operational Checklist

Before opening traffic to users, verify the following:

- [ ] **HTTPS / TLS enforced** at the load balancer or CDN for both frontend and API (also required for browser PNG clipboard copy).
- [ ] **Least-privilege DB role**: Runtime API connects with `SELECT`-only PostgreSQL credentials.
- [ ] **Strict `CORS_ORIGIN`**: Restricted to exact production frontend origin(s), never `*`.
- [ ] **SSL/TLS to PostgreSQL**: `PG_SSL=true` enabled (and configure CA verification `rejectUnauthorized: true` with your provider's root CA bundle in `backend/src/db/knexConfig.ts` for strict certificate pinning).
- [ ] **Trust Proxy**: If running behind Nginx/Cloudflare/ALB, enable `app.set('trust proxy', 1)` in `backend/src/app.ts` so `express-rate-limit` tracks real client IPs instead of the load balancer IP.
- [ ] **Distributed Rate Limiting**: Swap in-memory rate limiting for a Redis store (`rate-limit-redis`) when scaling beyond 1 backend replica.
- [ ] **Authentication & Audit Logging**: Add OIDC/JWT auth middleware in front of `/api/schema` and `/api/query`, and forward structured JSON logs (user ID, prompt, validated SQL, execution time, guardrail blocks) to your monitoring stack.

---

## 8. Post-Deployment Smoke Verification

Run these checks immediately after deployment:

```bash
# 1. Verify API health and confirm PostgreSQL connection
curl -sS https://api.yourdomain.com/api/health
# Expected: {"success":true,"data":{"status":"ok","databaseClient":"pg",...}}

# 2. Verify schema endpoint returns live table row counts
curl -sS https://api.yourdomain.com/api/schema

# 3. Verify natural-language analytical query
curl -sS -X POST https://api.yourdomain.com/api/query \
  -H "Content-Type: application/json" \
  -d '{"question":"Which branches have the highest rejection rate?"}'

# 4. Verify SQL safety guardrail blocks destructive prompts (expect HTTP 400 UNSAFE_SQL_BLOCKED)
curl -i -sS -X POST https://api.yourdomain.com/api/query \
  -H "Content-Type: application/json" \
  -d '{"question":"DROP TABLE customers"}'
```
