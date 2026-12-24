// backup.mjs and restore-check.mjs with scripts in place of docker and restic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backup } from "./backup.mjs";
import { restoreCheck } from "./restore-check.mjs";
import { lastSuccess } from "./server.mjs";

// argv: this script, folder of the fakes, word that makes the command fail, the arguments.
const common = `
const fs = require("node:fs"), path = require("node:path");
const [, , home, failing, ...args] = process.argv;
fs.appendFileSync(path.join(home, "log"), args.join(" ") + "\\n");
const fails = failing !== "" && args.includes(failing);
`;
const fakeDocker = `${common}
const rows = () => fs.readFileSync(path.join(home, args[0] === "exec" ? "restored" : "rows"), "utf8");
if (args.includes("pg_dump")) process.stdout.write(fails ? "PGD" : "PGDMP data");
else if (args.includes("pg_restore")) {
  if (!fs.readFileSync(0, "utf8").startsWith("PGDMP")) process.exitCode = 1;
} else if (args.includes("psql") && !fails) {
  require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
    if (line.includes("pg_export_snapshot")) console.log("00000003-0000001B-1");
    if (line.includes("pg_tables")) console.log(rows());
    if (line.includes("payment_mismatches=:")) fs.appendFileSync(path.join(home, "log"), "money\\n");
  });
} else if (args.includes("ps")) console.log("running-postgres");
else if (args.includes("inspect")) console.log("sha256:image");
if (fails) process.exitCode = 1;
`;
const fakeRestic = `${common}
const stored = path.join(home, "stored");
if (process.env.RESTIC_PASSWORD !== "for-restic") process.exitCode = 1;
if (args[0] === "backup" && !fails) fs.cpSync(args.at(-1), stored, { recursive: true });
if (args[0] === "restore") fs.cpSync(stored, path.join(args.at(-1), "var/lib/x"), { recursive: true });
if (fails) process.exitCode = 1;
`;

function setup(t, { dockerFails = "", resticFails = "" } = {}) {
  const home = mkdtempSync(join(tmpdir(), "saas-backup-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  writeFileSync(join(home, "docker.cjs"), fakeDocker);
  writeFileSync(join(home, "restic.cjs"), fakeRestic);
  writeFileSync(join(home, "log"), "");
  writeFileSync(join(home, "rows"), '{ "invoices" : 2, "users" : 3 }');
  writeFileSync(join(home, "restored"), '{ "users" : 3, "invoices" : 2 }');
  const folder = join(home, "state");
  // Without the --, Node would take the --env-file meant for docker.
  const fake = (name, fails) => [process.execPath, "--", join(home, name), home, fails];
  return {
    home,
    folder,
    log: () => readFileSync(join(home, "log"), "utf8").trim().split("\n"),
    options: {
      docker: fake("docker.cjs", dockerFails),
      restic: fake("restic.cjs", resticFails),
      folder,
      settings: { RESTIC_PASSWORD: "for-restic" },
      wait: 1,
    },
  };
}

test("a backup is one consistent dump with its row counts, stored and then thinned out", async (t) => {
  const { home, folder, log, options } = setup(t);
  await backup(options);

  const [session, dump, list, unlock, store, forget] = log();
  assert.match(session, /exec -T postgres psql /);
  assert.match(dump, /pg_dump -U postgres -Fc --snapshot=00000003-0000001B-1 -d saas_api_platform$/);
  assert.match(list, /pg_restore --list$/);
  assert.equal(unlock, "unlock");
  assert.match(store, /^backup --tag saas-database --host saas-production /);
  assert.equal(
    forget,
    "forget --tag saas-database --group-by tags --keep-within 2d --keep-daily 14 --keep-weekly 8 --keep-monthly 12 --prune",
  );
  assert.equal(readFileSync(join(home, "stored", "database.dump"), "utf8"), "PGDMP data");
  assert.deepEqual(JSON.parse(readFileSync(join(home, "stored", "rows.json"), "utf8")), {
    invoices: 2,
    users: 3,
  });
  assert.ok(Date.now() - lastSuccess(folder, "backup") < 60_000);
  assert.ok(!existsSync(join(folder, "backup")), "The readable copy is gone");
});

test("a dump that breaks off, or an unreadable one, never reaches the repository", async (t) => {
  for (const dockerFails of ["psql", "pg_dump", "--list"]) {
    const { folder, log, options } = setup(t, { dockerFails });
    await assert.rejects(backup(options));
    assert.ok(!log().some((line) => line.startsWith("backup ")), dockerFails);
    assert.equal(lastSuccess(folder, "backup"), null);
    assert.ok(!existsSync(join(folder, "backup")));
  }
});

test("a backup without docker fails instead of waiting", async (t) => {
  const { options } = setup(t);
  await assert.rejects(backup({ ...options, docker: ["no-such-command-here"] }));
});

test("a failed upload or clean-up is not a success, and nothing leaks into the message", async (t) => {
  for (const resticFails of ["backup", "forget"]) {
    const { folder, options } = setup(t, { resticFails });
    await assert.rejects(backup(options), (error) => {
      assert.match(error.message, new RegExp(resticFails));
      assert.doesNotMatch(error.message, /for-restic/);
      return true;
    });
    assert.equal(lastSuccess(folder, "backup"), null);
  }
});

test("a stored backup is restored apart from everything and checked", async (t) => {
  const { folder, log, options } = setup(t);
  await backup(options);
  const before = log().length;
  assert.equal(await restoreCheck(options), 2);

  const lines = log().slice(before);
  const start = lines.find((line) => line.startsWith("run "));
  assert.match(start, /--network none .* sha256:image$/);
  assert.doesNotMatch(start, /PASSWORD|publish|-p /);
  const restore = lines.findIndex((line) => line.includes("pg_restore"));
  assert.match(lines[restore], /^exec -i saas-restore-check pg_restore .*--exit-on-error/);
  // The role exists before the dump grants rights to it.
  assert.match(lines[restore - 1], /psql/);
  assert.ok(lines.includes("money"), "The money is checked as well");
  assert.match(lines.at(-1), /^rm --force --volumes saas-restore-check$/);
  // Only the restored container was written to.
  assert.ok(lines.every((line) => !line.includes("exec -T postgres")));
  assert.ok(lastSuccess(folder, "restore-check"));
  assert.ok(!existsSync(join(folder, "restore")));
});

test("missing rows, or a container that does not start, fail the check and leave nothing", async (t) => {
  const { home, folder, log, options } = setup(t);
  await backup(options);
  writeFileSync(join(home, "restored"), '{ "users" : 3, "invoices" : 1 }');
  await assert.rejects(restoreCheck(options), /other numbers of rows/);
  assert.match(log().at(-1), /^rm --force/);
  const stuck = [...options.docker.slice(0, -1), "pg_isready"];
  await assert.rejects(restoreCheck({ ...options, docker: stuck }), /pg_isready/);
  assert.equal(lastSuccess(folder, "restore-check"), null);
  assert.ok(!existsSync(join(folder, "restore")));
});
