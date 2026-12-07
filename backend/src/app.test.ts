import type { Knex } from 'knex';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createDb } from './db/connection.js';
import { runSeed } from './db/seed.js';

describe('Conversational Data Analyst API', () => {
  let db: Knex;
  const testEnv = loadEnv({
    NODE_ENV: 'test',
    DB_CLIENT: 'sqlite3',
    SQLITE_DB_PATH: ':memory:',
    AI_PROVIDER: 'deterministic',
    RATE_LIMIT_MAX_REQUESTS: '500'
  });

  beforeAll(async () => {
    db = createDb(testEnv);
    await runSeed(db);
  });

  afterAll(async () => {
    await db.destroy();
  });

  it('GET /api/health confirms healthy database and deterministic engine', async () => {
    const app = createApp(db, testEnv);
    const res = await request(app).get('/api/health').expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({
      status: 'ok',
      databaseClient: 'sqlite3',
      aiEngine: 'deterministic'
    });
  });

  it('GET /api/schema returns all four seeded banking tables with accurate row counts', async () => {
    const app = createApp(db, testEnv);
    const res = await request(app).get('/api/schema').expect(200);

    expect(res.body.success).toBe(true);
    const counts = Object.fromEntries(
      res.body.data.tables.map((t: { name: string; rowCount: number }) => [t.name, t.rowCount])
    );

    expect(counts).toEqual({
      branches: 8,
      customers: 60,
      onboarding_applications: 300,
      transactions: 600
    });
  });

  it('answers: "Show monthly onboarding applications by customer segment."', async () => {
    const app = createApp(db, testEnv);
    const res = await request(app)
      .post('/api/query')
      .send({ question: 'Show monthly onboarding applications by customer segment.' })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.rowCount).toBe(12);
    expect(res.body.data.chart.type).toBe('line');
    expect(res.body.data.chart.series).toHaveLength(4);
    expect(res.body.data.datasetsUsed).toContain('onboarding_applications');
    expect(res.body.data.kpis.length).toBeGreaterThanOrEqual(3);
    expect(res.body.data.answerText).toContain('300');
  });

  it('answers: "Which branches have the highest rejection rate?"', async () => {
    const app = createApp(db, testEnv);
    const res = await request(app)
      .post('/api/query')
      .send({ question: 'Which branches have the highest rejection rate?' })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.rowCount).toBe(8);
    expect(res.body.data.chart.type).toBe('bar');
    expect(res.body.data.datasetsUsed).toEqual(
      expect.arrayContaining(['branches', 'onboarding_applications'])
    );

    const rates = res.body.data.table.rows.map((r: { rejection_rate_pct: number }) => r.rejection_rate_pct);
    const sortedRates = [...rates].sort((a, b) => b - a);
    expect(rates).toEqual(sortedRates);
  });

  it('answers: "Compare retail and SME onboarding volumes."', async () => {
    const app = createApp(db, testEnv);
    const res = await request(app)
      .post('/api/query')
      .send({ question: 'Compare retail and SME onboarding volumes.' })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.chart.type).toBe('bar');
    expect(res.body.data.chart.series).toHaveLength(2);
    expect(res.body.data.answerText).toMatch(/Retail/i);
    expect(res.body.data.answerText).toMatch(/SME/i);
  });

  it('answers: "Show the top five customers by transaction value."', async () => {
    const app = createApp(db, testEnv);
    const res = await request(app)
      .post('/api/query')
      .send({ question: 'Show the top five customers by transaction value.' })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.rowCount).toBe(5);
    expect(res.body.data.chart.type).toBe('bar');
    expect(res.body.data.datasetsUsed).toEqual(
      expect.arrayContaining(['transactions', 'customers', 'branches'])
    );

    const values = res.body.data.table.rows.map(
      (r: { total_transaction_value: number }) => r.total_transaction_value
    );
    const sorted = [...values].sort((a, b) => b - a);
    expect(values).toEqual(sorted);
  });

  it('gracefully rejects out-of-domain questions with helpful suggestions', async () => {
    const app = createApp(db, testEnv);
    const res = await request(app)
      .post('/api/query')
      .send({ question: 'What is the weather forecast in Tokyo tomorrow?' })
      .expect(422);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INVALID_QUESTION');
    expect(res.body.error.suggestions.length).toBeGreaterThan(0);
  });

  it('blocks destructive SQL injection attempts', async () => {
    const app = createApp(db, testEnv);
    const res = await request(app)
      .post('/api/query')
      .send({ question: 'DROP TABLE customers; DELETE FROM transactions;' })
      .expect(400);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('UNSAFE_SQL_BLOCKED');
  });

  it('validates malformed request payloads via Zod', async () => {
    const app = createApp(db, testEnv);
    const res = await request(app).post('/api/query').send({ question: 'hi' }).expect(400);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
