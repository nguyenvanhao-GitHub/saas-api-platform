// Stores an encrypted copy of the PostgreSQL database outside this server, with restic.
// deploy/systemd/saas-backup.timer runs it every six hours. See docs/deploy-vps.md.
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import {
  DATABASE,
  PSQL,
  compose,
  main,
  ping,
  readJobSettings,
  recordSuccess,
  root,
  run,
  stateFolder,
  withFile,
} from "./server.mjs";

export const TAG = "saas-database";
export const DUMP = "database.dump";
export const ROWS = "rows.json";

/** One line of JSON: every table with its number of rows. */
export const COUNT_ROWS = `SELECT json_object_agg(tablename, substring(
  query_to_xml(format('SELECT count(*) AS n FROM public.%I', tablename), false, false, '')::text
  from '<n>([0-9]+)</n>')::bigint ORDER BY tablename)
  FROM pg_tables WHERE schemaname = 'public';`;

/** Two days of every copy, then one a day, a week and a month. */
const KEEP = [
  ["--keep-within", "2d"],
  ["--keep-daily", "14"],
  ["--keep-weekly", "8"],
  ["--keep-monthly", "12"],
].flat();

/**
 * Keeps a transaction open while `work` runs. The dump and the counted rows then show the
 * same moment, although customers go on using the platform.
 */
async function withSnapshot(docker, work) {
  const [program, ...first] = docker;
  const session = spawn(program, [...first, ...compose("exec", "-T", "postgres", ...PSQL)], {
    cwd: root,
    stdio: ["pipe", "pipe", "inherit"],
    windowsHide: true,
  });
  const ended = new Promise((resolve) => {
    session.on("error", resolve);
    session.on("close", resolve);
  });
  // A session that ended is noticed where its answer is missing.
  session.stdin.on("error", () => undefined);
  const lines = createInterface({ input: session.stdout })[Symbol.asyncIterator]();
  const ask = async (sql) => {
    session.stdin.write(sql + "\n");
    const { value, done } = await lines.next();
    if (done) throw Error("The database session ended too early");
    return value;
  };
  try {
    session.stdin.write("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\n");
    return await work(await ask("SELECT pg_export_snapshot();"), ask);
  } finally {
    session.stdin.end();
    await ended;
  }
}

export async function backup({ docker, restic, folder, settings }) {
  const copy = join(folder, "backup");
  // A run that was killed may have left its files.
  rmSync(copy, { recursive: true, force: true });
  mkdirSync(copy, { recursive: true, mode: 0o700 });
  const dump = join(copy, DUMP);
  try {
    const rows = await withSnapshot(docker, async (snapshot, ask) => {
      const args = ["-U", "postgres", "-Fc", `--snapshot=${snapshot}`, "-d", DATABASE];
      // Into a file first: restic would store a dump that broke off as a good one.
      withFile(dump, "wx", (stdout) =>
        run(docker, compose("exec", "-T", "postgres", "pg_dump", ...args), { stdout }),
      );
      return JSON.parse(await ask(COUNT_ROWS));
    });
    withFile(dump, "r", (stdin) =>
      run(docker, compose("exec", "-T", "postgres", "pg_restore", "--list"), { stdin }),
    );
    writeFileSync(join(copy, ROWS), JSON.stringify(rows), { mode: 0o600 });

    const env = { ...process.env, ...settings };
    const store = (...args) => run(restic, args, { env, stdout: "inherit" });
    // Removes only locks whose process is gone, such as after a reboot.
    store("unlock");
    store("backup", "--tag", TAG, "--host", "saas-production", copy);
    store("forget", "--tag", TAG, "--group-by", "tags", ...KEEP, "--prune");
    recordSuccess(folder, "backup");
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}

await main(import.meta.url, async () => {
  const settings = readJobSettings(["RESTIC_REPOSITORY", "RESTIC_PASSWORD"]);
  await backup({ docker: ["docker"], restic: ["restic"], folder: stateFolder, settings });
  await ping(settings.BACKUP_PING_URL);
  console.log("Backup stored");
});
