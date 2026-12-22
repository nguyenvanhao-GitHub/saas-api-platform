import { readFileSync } from 'fs';
import { join } from 'path';
import { Client } from 'pg';
import { assertTestDatabase } from './database-safety';

it('restricts the production SQL role to data operations and append-only audit', async () => {
  const url = new URL(process.env.DATABASE_URL!);
  assertTestDatabase(url);
  const db = new Client({ connectionString: url.toString() });
  await db.connect();
  try {
    assertTestDatabase(url, (await db.query('select current_database() as name')).rows[0].name);
    await db.query('BEGIN');
    // Both the role and all grant changes are local to this rolled-back transaction.
    await db.query('CREATE ROLE saas_runtime NOLOGIN');
    const sql = readFileSync(join(__dirname, '../../deploy/runtime-grants.sql'), 'utf8')
      .replace(/^BEGIN;/m, '')
      .replace(/COMMIT;\s*$/, '');
    await db.query(sql);
    await db.query(sql);
    await db.query('SET LOCAL ROLE saas_runtime');
    const result = await db.query(`SELECT has_table_privilege('users','INSERT') AS write,
    has_table_privilege('users','TRUNCATE') AS truncate,
    has_table_privilege('audit_logs','UPDATE') AS audit_change,
    has_table_privilege('audit_logs','INSERT') AS audit_append,
    has_schema_privilege('public','CREATE') AS ddl`);
    expect(result.rows[0]).toEqual({
      write: true,
      truncate: false,
      audit_change: false,
      audit_append: true,
      ddl: false,
    });
    const meta = await db.query(
      "SELECT has_table_privilege(oid,'UPDATE') as edit FROM pg_class WHERE relname='_prisma_migrations'",
    );
    expect(meta.rows.some((r) => r.edit)).toBe(false);
    await db.query('SELECT id FROM users LIMIT 1');
  } finally {
    await db.query('ROLLBACK');
    await db.end();
  }
});
