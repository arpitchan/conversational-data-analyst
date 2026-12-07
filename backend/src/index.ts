import { env } from './config/env.js';
import { closeDb, getDb } from './db/connection.js';
import { runMigrations } from './db/schema.js';
import { runSeed } from './db/seed.js';
import { createApp } from './app.js';
import { resolveActiveAiProvider } from './services/llmEngine.js';

async function bootstrap(): Promise<void> {
  const db = getDb();

  // Ensure schema exists and auto-seed local SQLite if empty for zero-friction dev startup
  await runMigrations(db);
  const existingBranches = await db('branches').count<{ cnt: number | string }>('* as cnt').first();
  if (Number(existingBranches?.cnt ?? 0) === 0 && env.DB_CLIENT === 'sqlite3') {
    const summary = await runSeed(db);
    console.log('Auto-seeded local SQLite banking database:', summary);
  }

  const app = createApp(db, env);
  const server = app.listen(env.PORT, () => {
    console.log(
      `Conversational Data Analyst API listening on http://localhost:${env.PORT} (db=${env.DB_CLIENT}, ai=${resolveActiveAiProvider(env)})`
    );
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await closeDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((error) => {
  console.error('Failed to start backend server:', error);
  process.exit(1);
});
