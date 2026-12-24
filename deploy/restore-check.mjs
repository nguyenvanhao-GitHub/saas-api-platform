// Proves that the newest backup can be restored: into a throwaway PostgreSQL without a
// network, where the rows and the money must add up. The running database is not touched.
// deploy/systemd/saas-restore-check.timer runs it every week. See docs/deploy-vps.md.
import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { COUNT_ROWS, DUMP, ROWS, TAG } from "./backup.mjs";
import {
  DATABASE,
  PSQL,
  compose,
  main,
  ping,
  readJobSettings,
  recordSuccess,
  run,
  stateFolder,
  withFile,
} from "./server.mjs";

const CONTAINER = "saas-restore-check";

export async function restoreCheck({ docker, restic, folder, settings, wait = 1000 }) {
  const target = join(folder, "restore");
  const inside = (...args) => ["exec", "-i", CONTAINER, ...args];
  const query = (input) => run(docker, inside(...PSQL), { input });
  const cleanUp = () => {
    rmSync(target, { recursive: true, force: true });
    try {
      run(docker, ["rm", "--force", "--volumes", CONTAINER]);
    } catch {
      // There was none.
    }
  };

  cleanUp();
  mkdirSync(target, { recursive: true, mode: 0o700 });
  try {
    const env = { ...process.env, ...settings };
    run(restic, ["restore", "latest", "--tag", TAG, "--target", target], {
      env,
      stdout: "inherit",
    });
    // restic keeps the folders in which the files were.
    const found = readdirSync(target, { recursive: true }).find((path) => basename(path) === DUMP);
    if (!found) throw Error("The newest backup contains no database");
    const copy = join(target, dirname(found));

    // The version that production runs.
    const running = run(docker, compose("ps", "-q", "postgres")).trim();
    if (!running) throw Error("PostgreSQL is not running, so its version is unknown");
    const image = run(docker, ["inspect", "--format", "{{.Image}}", running]).trim();
    // Nothing can connect from outside, so it needs no password.
    const options = ["--network", "none", "--memory", "512m"];
    options.push("--env", "POSTGRES_HOST_AUTH_METHOD=trust", "--env", `POSTGRES_DB=${DATABASE}`);
    run(docker, ["run", "--detach", "--name", CONTAINER, ...options, image]);
    for (let attempt = 1; ; attempt++) {
      try {
        run(docker, inside("pg_isready", "-h", "127.0.0.1", "-U", "postgres", "-d", DATABASE));
        break;
      } catch (error) {
        if (attempt === 60) throw error;
        await pause(wait);
      }
    }

    // The dump grants rights to this role, and roles are not part of a dump.
    query("CREATE ROLE saas_runtime NOLOGIN;\n");
    withFile(join(copy, DUMP), "r", (stdin) => {
      const args = ["-U", "postgres", "-d", DATABASE, "--exit-on-error", "--single-transaction"];
      run(docker, inside("pg_restore", ...args), { stdin });
    });
    const expected = JSON.parse(readFileSync(join(copy, ROWS), "utf8"));
    const restored = JSON.parse(query(COUNT_ROWS + "\n"));
    assert.deepEqual(restored, expected, "The restored tables have other numbers of rows");
    const money = readFileSync(new URL("./check-pilot.sql", import.meta.url), "utf8");
    run(docker, inside(...PSQL), { input: money, stdout: "inherit" });
    recordSuccess(folder, "restore-check");
    return Object.keys(restored).length;
  } finally {
    cleanUp();
  }
}

await main(import.meta.url, async () => {
  const settings = readJobSettings(["RESTIC_REPOSITORY", "RESTIC_PASSWORD"]);
  const tables = await restoreCheck({
    docker: ["docker"],
    restic: ["restic"],
    folder: stateFolder,
    settings,
  });
  await ping(settings.RESTORE_PING_URL);
  console.log(`Restored and checked ${tables} tables`);
});
