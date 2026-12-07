import knex, { type Knex } from 'knex';
import { env, type AppEnv } from '../config/env.js';
import { buildKnexConfig } from './knexConfig.js';

let singletonDb: Knex | null = null;

export function createDb(appEnv: AppEnv = env): Knex {
  return knex(buildKnexConfig(appEnv));
}

export function getDb(): Knex {
  if (!singletonDb) {
    singletonDb = createDb(env);
  }
  return singletonDb;
}

export async function closeDb(): Promise<void> {
  if (singletonDb) {
    await singletonDb.destroy();
    singletonDb = null;
  }
}
