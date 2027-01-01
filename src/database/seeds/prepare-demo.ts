import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';

import { AppDataSource } from '../../config/database/data-source';
import { readTarget } from './create-user';
import { assertDemoTarget, seedDemo } from './demo-seed';

/**
 * Creates the demo database if it is missing, migrates it and seeds it.
 * With --reset it is dropped first. See docs/demo-data.md.
 */
async function createDatabase(database: string, reset: boolean): Promise<void> {
  const { host, port, username, password, url } =
    AppDataSource.options as PostgresConnectionOptions;
  if (url) {
    throw new Error('Use the DB_* variables, not SUPABASE_DB_URL.');
  }

  const maintenance = new DataSource({
    type: 'postgres',
    host,
    port,
    username,
    password,
    database: 'postgres',
  });
  await maintenance.initialize();
  try {
    // The name passed the allowlist, so it is safe to inline: Postgres takes
    // no parameters here. Without FORCE the drop fails while an API uses it.
    if (reset) {
      await maintenance.query(`DROP DATABASE IF EXISTS "${database}"`);
    }
    const found: unknown[] = await maintenance.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [database],
    );
    if (found.length === 0) {
      await maintenance.query(`CREATE DATABASE "${database}"`);
    }
  } finally {
    await maintenance.destroy();
  }
}

async function run(): Promise<void> {
  Logger.overrideLogger(['warn', 'error']);
  const target = readTarget();
  assertDemoTarget(target);
  await createDatabase(target.database, process.argv.includes('--reset'));

  await AppDataSource.initialize();
  try {
    await AppDataSource.runMigrations();
    await seedDemo(AppDataSource, new Date());
    console.log(`Demo data ready in ${target.database}.`);
  } finally {
    await AppDataSource.destroy();
  }
}

run().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Demo seed failed: ${message}`);
  process.exitCode = 1;
});
