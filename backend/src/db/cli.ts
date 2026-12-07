import { closeDb, getDb } from './connection.js';
import { dropAllTables, runMigrations } from './schema.js';
import { runSeed } from './seed.js';

async function main(): Promise<void> {
  const command = process.argv[2] ?? 'seed';
  const db = getDb();

  try {
    if (command === 'migrate') {
      await runMigrations(db);
      console.log('Database migrations completed successfully.');
    } else if (command === 'seed') {
      const summary = await runSeed(db);
      console.log('Database seeded successfully:', summary);
    } else if (command === 'reset') {
      await dropAllTables(db);
      await runMigrations(db);
      const summary = await runSeed(db);
      console.log('Database reset and seeded successfully:', summary);
    } else {
      console.error(`Unknown db command "${command}". Expected: migrate | seed | reset`);
      process.exitCode = 1;
    }
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error('Database CLI failed:', error);
  process.exit(1);
});
