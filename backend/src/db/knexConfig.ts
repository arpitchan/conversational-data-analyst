import fs from 'node:fs';
import path from 'node:path';
import type { Knex } from 'knex';
import type { AppEnv } from '../config/env.js';

export function buildKnexConfig(appEnv: AppEnv): Knex.Config {
  if (appEnv.DB_CLIENT === 'pg') {
    const connection: Knex.PgConnectionConfig | string = appEnv.DATABASE_URL
      ? {
          connectionString: appEnv.DATABASE_URL,
          ssl: appEnv.PG_SSL ? { rejectUnauthorized: false } : false
        }
      : {
          host: appEnv.PG_HOST,
          port: appEnv.PG_PORT,
          database: appEnv.PG_DATABASE,
          user: appEnv.PG_USER,
          password: appEnv.PG_PASSWORD,
          ssl: appEnv.PG_SSL ? { rejectUnauthorized: false } : false
        };

    return {
      client: 'pg',
      connection,
      pool: {
        min: appEnv.PG_POOL_MIN,
        max: appEnv.PG_POOL_MAX
      }
    };
  }

  // SQLite via better-sqlite3 for zero-dependency local dev & testing
  const dbPath = appEnv.RESOLVED_SQLITE_PATH;
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  return {
    client: 'better-sqlite3',
    connection: {
      filename: dbPath
    },
    useNullAsDefault: true,
    pool: {
      afterCreate: (
        conn: { pragma?: (sql: string) => void },
        done: (err: Error | null, conn: unknown) => void
      ) => {
        try {
          conn.pragma?.('foreign_keys = ON');
          done(null, conn);
        } catch (err) {
          done(err instanceof Error ? err : new Error(String(err)), conn);
        }
      }
    }
  };
}
