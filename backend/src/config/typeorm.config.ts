import { DataSourceOptions } from 'typeorm';
import { MIGRATIONS } from '../database/migrations';
import { ENTITIES } from './entities';

/**
 * Single source of truth for TypeORM settings, shared by the Nest app,
 * the migration CLI (data-source.ts) and the seed script.
 * synchronize is always false: the schema is managed by migrations.
 */
export function buildTypeOrmOptions(env: NodeJS.ProcessEnv = process.env): DataSourceOptions {
  const ssl = String(env.DB_SSL ?? 'false') === 'true' ? { rejectUnauthorized: false } : false;
  const common = {
    type: 'postgres' as const,
    entities: ENTITIES,
    migrations: MIGRATIONS,
    synchronize: false,
    migrationsTableName: 'migrations',
    uuidExtension: 'pgcrypto' as const,
    logging: env.TYPEORM_LOGGING === 'true',
    ssl,
  };
  if (env.DATABASE_URL) {
    return { ...common, url: env.DATABASE_URL };
  }
  return {
    ...common,
    host: env.DB_HOST ?? 'localhost',
    port: Number(env.DB_PORT ?? 5432),
    username: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
  };
}
