import type { Knex } from 'knex';
import type { AllowedTableName } from '../db/schema.js';
import { validateAndSanitizeSql } from '../security/sqlGuard.js';
import { AppError } from '../utils/errors.js';

export type SqlRow = Record<string, string | number | null>;

export interface ExecutedQueryResult {
  rows: SqlRow[];
  safeSql: string;
  tablesUsed: AllowedTableName[];
  executionTimeMs: number;
  truncated: boolean;
}

/**
 * Normalizes Knex raw query output across SQLite (array of rows) and PostgreSQL ({ rows }).
 * Also normalizes numeric strings returned by PostgreSQL `numeric`/`bigint` aggregates.
 */
function normalizeRows(rawResult: unknown): SqlRow[] {
  const rawRows: Array<Record<string, unknown>> = Array.isArray(rawResult)
    ? rawResult
    : typeof rawResult === 'object' &&
        rawResult !== null &&
        'rows' in rawResult &&
        Array.isArray((rawResult as { rows: unknown }).rows)
      ? (rawResult as { rows: Array<Record<string, unknown>> }).rows
      : [];

  return rawRows.map((row) => {
    const normalized: SqlRow = {};
    for (const [key, value] of Object.entries(row)) {
      if (value === null || value === undefined) {
        normalized[key] = null;
      } else if (typeof value === 'number') {
        normalized[key] = Number.isFinite(value) ? Number(value.toFixed(4)) : null;
      } else if (typeof value === 'bigint') {
        normalized[key] = Number(value);
      } else if (typeof value === 'string') {
        // PostgreSQL returns SUM/AVG/COUNT/DECIMAL as strings — convert pure numeric strings safely
        if (/^-?\d+(\.\d+)?$/.test(value) && !/^0\d+/.test(value)) {
          const parsed = Number(value);
          normalized[key] = Number.isFinite(parsed) ? Number(parsed.toFixed(4)) : value;
        } else {
          normalized[key] = value;
        }
      } else if (value instanceof Date) {
        normalized[key] = value.toISOString().slice(0, 10);
      } else {
        normalized[key] = String(value);
      }
    }
    return normalized;
  });
}

export async function executeSafeSelectQuery(options: {
  db: Knex;
  sql: string;
  bindings?: readonly (string | number)[];
  maxRows: number;
  timeoutMs: number;
}): Promise<ExecutedQueryResult> {
  const { db, sql, bindings = [], maxRows, timeoutMs } = options;

  // Enforce SQL safety guard on EVERY query before execution
  const { safeSql, tablesUsed, appliedLimit } = validateAndSanitizeSql(sql, maxRows);

  const startedAt = performance.now();

  try {
    const isPg = db.client.config.client === 'pg';
    const rawQuery = db.raw(safeSql, [...bindings]);
    const timedQuery = isPg
      ? rawQuery.timeout(timeoutMs, { cancel: true })
      : rawQuery.timeout(timeoutMs);

    const rawResult: unknown = await timedQuery;
    const rows = normalizeRows(rawResult);
    const executionTimeMs = Math.max(1, Math.round(performance.now() - startedAt));

    return {
      rows,
      safeSql,
      tablesUsed,
      executionTimeMs,
      truncated: rows.length >= appliedLimit && appliedLimit === maxRows
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError({
      message: 'We could not execute the generated query against the banking database. Please try rephrasing your question.',
      statusCode: 500,
      code: 'QUERY_EXECUTION_ERROR'
    });
  }
}
