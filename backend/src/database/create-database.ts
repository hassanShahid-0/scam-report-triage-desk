/* eslint-disable no-console */
import 'reflect-metadata';
import * as dotenv from 'dotenv';
import { DataSource } from 'typeorm';

dotenv.config();

/**
 * Creates the application database (DB_NAME) if it does not exist yet, using the
 * DB_USER / DB_PASSWORD from backend/.env. Connects to the built-in "postgres"
 * maintenance database to do it. Skipped when DATABASE_URL is used (managed hosts).
 */
async function main(): Promise<void> {
  if (process.env.DATABASE_URL) {
    console.log('DATABASE_URL is set - the hosting provider manages the database, skipping.');
    return;
  }
  const name = process.env.DB_NAME ?? 'srtd';
  if (!/^[A-Za-z0-9_]+$/.test(name))
    throw new Error(`DB_NAME "${name}" may only contain letters, digits and _`);

  const admin = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 5432),
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: 'postgres',
  });
  await admin.initialize();
  try {
    const rows: unknown[] = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      name,
    ]);
    if (rows.length > 0) {
      console.log(`Database "${name}" already exists.`);
    } else {
      await admin.query(`CREATE DATABASE "${name}"`);
      console.log(`Created database "${name}".`);
    }
  } finally {
    await admin.destroy();
  }
}

main().catch((err: Error) => {
  console.error(`Could not create the database: ${err.message}`);
  console.error(
    'Check DB_HOST, DB_PORT, DB_USER and DB_PASSWORD in backend/.env and that PostgreSQL is running.',
  );
  process.exit(1);
});
