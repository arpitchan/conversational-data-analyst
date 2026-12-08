import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// backend/src/config -> repo root is 3 levels up
const repoRoot = path.resolve(__dirname, '../../..');
const backendRoot = path.resolve(__dirname, '../..');

const rootEnvPath = path.join(repoRoot, '.env');
const backendEnvPath = path.join(backendRoot, '.env');

if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else if (fs.existsSync(backendEnvPath)) {
  dotenv.config({ path: backendEnvPath });
} else {
  dotenv.config();
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  MAX_QUERY_ROWS: z.coerce.number().int().min(10).max(1000).default(200),
  QUERY_TIMEOUT_MS: z.coerce.number().int().min(500).max(30000).default(5000),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(5).default(60),

  // Database config
  DB_CLIENT: z.enum(['sqlite3', 'pg']).default('sqlite3'),
  SQLITE_DB_PATH: z.string().default('./data/banking_analyst.sqlite'),
  DATABASE_URL: z.string().optional(),
  PG_HOST: z.string().default('localhost'),
  PG_PORT: z.coerce.number().int().default(5432),
  PG_DATABASE: z.string().default('conversational_analyst'),
  PG_USER: z.string().default('analyst_user'),
  PG_PASSWORD: z.string().default(''),
  PG_SSL: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  PG_POOL_MIN: z.coerce.number().int().min(0).default(2),
  PG_POOL_MAX: z.coerce.number().int().min(1).default(10),

  // AI provider config
  AI_PROVIDER: z.enum(['auto', 'openai', 'gemini', 'deterministic']).default('auto'),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3-flash-preview')
});

export type AppEnv = z.infer<typeof envSchema> & {
  RESOLVED_SQLITE_PATH: string;
};

export function loadEnv(overrides?: Record<string, string | undefined>): AppEnv {
  const parsed = envSchema.parse({
    ...process.env,
    ...overrides
  });

  const resolvedSqlitePath =
    parsed.SQLITE_DB_PATH === ':memory:'
      ? ':memory:'
      : path.isAbsolute(parsed.SQLITE_DB_PATH)
        ? parsed.SQLITE_DB_PATH
        : path.resolve(backendRoot, parsed.SQLITE_DB_PATH);

  return {
    ...parsed,
    RESOLVED_SQLITE_PATH: resolvedSqlitePath
  };
}

export const env: AppEnv = loadEnv();
