// Local synthetic fixtures only. Stop writers first. Never replace a database.
// Keep the archive in memory and reject large datasets in this local drill.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const url = new URL(process.env.E2E_DATABASE_URL);
const source = "saas_api_platform_test";
if (
  process.env.NODE_ENV === "production" ||
  !["postgresql:", "postgres:"].includes(url.protocol) ||
  url.hostname !== "127.0.0.1" ||
  !url.port ||
  !url.username ||
  url.pathname !== "/" + source ||
  !["", "?schema=public"].includes(url.search)
)
  throw new Error("Expected an isolated PostgreSQL test database on 127.0.0.1");
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !/^PG/i.test(name)),
);
Object.assign(env, {
  PGHOST: "127.0.0.1",
  PGHOSTADDR: "127.0.0.1",
  PGPORT: url.port,
  PGUSER: decodeURIComponent(url.username),
  PGPASSWORD: decodeURIComponent(url.password),
  PGCONNECT_TIMEOUT: "5",
});
const run = (tool, args, input) =>
  execFileSync(tool, ["--no-password", ...args], {
    env,
    input,
    maxBuffer: 64 * 1024 * 1024,
    timeout: 120000,
    stdio: ["pipe", "pipe", "inherit"],
  });
const sql = (name, query) =>
  run("psql", ["-XAt", "-v", "ON_ERROR_STOP=1", "-d", name, "-c", query])
    .toString()
    .trim();
function counts(name) {
  assert.equal(sql(name, "SELECT current_database()"), name);
  const queries = sql(
    name,
    `SELECT format('SELECT %L, count(*) FROM public.%I', tablename, tablename)
    FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
  );
  assert.ok(
    queries.includes("_prisma_migrations"),
    "Missing migration history",
  );
  return sql(name, queries.split(/\r?\n/).join(" UNION ALL ") + " ORDER BY 1");
}
const target = "drill_" + randomUUID().replaceAll("-", "");
const start = Date.now();
const before = counts(source);
const archive = run("pg_dump", ["-Fc", "-d", source]);
run("createdb", ["--maintenance-db=postgres", target]);
console.log("Created isolated local restore target", target);
run(
  "pg_restore",
  ["--exit-on-error", "--single-transaction", "-d", target],
  archive,
);
assert.equal(counts(target), before, "Restored row counts differ");
const checks = fileURLToPath(new URL("./check-pilot.sql", import.meta.url));
console.log(
  run("psql", ["-X", "-v", "ON_ERROR_STOP=1", "-d", target, "-f", checks])
    .toString()
    .trim(),
);
console.log(
  JSON.stringify({
    tables: before.split("\n").length,
    archiveBytes: archive.length,
    elapsedMs: Date.now() - start,
  }),
);
