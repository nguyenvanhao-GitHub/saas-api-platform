import { execSync } from 'child_process';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { Client } from 'pg';
import './test-env';
import { assertTestDatabase } from './database-safety';

const MIGRATIONS_DIR = join(__dirname, '..', 'prisma', 'migrations');

async function withClient<T>(
  connectionString: string,
  fn: (client: Client) => Promise<T>,
): Promise<T> {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/**
 * Prepares the test database once per run.
 *
 * Default: `prisma migrate deploy`, exactly what production runs.
 * E2E_APPLY_SQL=true: recreate the database and execute the migration SQL files
 * directly — for environments where Prisma's native schema engine cannot be
 * downloaded. Both paths apply the same committed migrations.
 */
export default async function globalSetup(): Promise<void> {
  const url = new URL(process.env.DATABASE_URL!);
  assertTestDatabase(url);
  const database = url.pathname.slice(1).replace(/"/g, '');
  const adminUrl = new URL(url.toString());
  adminUrl.pathname = '/postgres';
  adminUrl.search = '';

  // Not UTC on purpose: the application must store correct times on any server.
  const setTimeZone = `ALTER DATABASE "${database}" SET timezone TO 'Asia/Ho_Chi_Minh'`;

  if (process.env.E2E_APPLY_SQL === 'true') {
    await withClient(adminUrl.toString(), async (client) => {
      await client.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
      await client.query(`CREATE DATABASE "${database}"`);
      await client.query(setTimeZone);
    });
    const dbUrl = new URL(url.toString());
    dbUrl.search = '';
    await withClient(dbUrl.toString(), async (client) => {
      const folders = readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort();
      for (const folder of folders) {
        await client.query(readFileSync(join(MIGRATIONS_DIR, folder, 'migration.sql'), 'utf8'));
      }
    });
    return;
  }

  await withClient(adminUrl.toString(), async (client) => {
    const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
    if (exists.rowCount === 0) await client.query(`CREATE DATABASE "${database}"`);
    await client.query(setTimeZone);
  });
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: process.env });
}
