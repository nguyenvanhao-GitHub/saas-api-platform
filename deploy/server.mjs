// What the scheduled jobs on the server share: backup.mjs, restore-check.mjs, watch.mjs.
import { spawnSync } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readEnvironment } from "./environment.mjs";

export const root = fileURLToPath(new URL("..", import.meta.url));
/** Where the jobs remember their results. systemd creates it and sets the variable. */
export const stateFolder = process.env.STATE_DIRECTORY ?? "/var/lib/saas-platform";
export const DATABASE = "saas_api_platform";
/** Inside the PostgreSQL container the local socket needs no password. */
export const PSQL = ["psql", "-XAtq", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", DATABASE];

export const compose = (...args) => [
  "compose",
  "--env-file",
  "deploy/.env.prod",
  "-f",
  "docker-compose.prod.yml",
  ...args,
];

/**
 * Runs a command and returns what it printed. `command` is a list, so that tests can put
 * a script in place of docker. Never pass a secret in `args`: every user of the server can
 * read the arguments of a running process.
 */
export function run(command, args, { env = process.env, input, stdin, stdout = "pipe" } = {}) {
  const [program, ...first] = command;
  const result = spawnSync(program, [...first, ...args], {
    cwd: root,
    env,
    input,
    stdio: [stdin ?? (input === undefined ? "ignore" : "pipe"), stdout, "inherit"],
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error("Failed: " + [program, ...args].join(" "));
  return result.stdout;
}

/** Opens a file only for `work`, which gets the number that `run` takes as stdin or stdout. */
export function withFile(path, flags, work) {
  const file = openSync(path, flags, 0o600);
  try {
    return work(file);
  } finally {
    closeSync(file);
  }
}

/** Settings of the jobs. `names` are those the caller cannot work without. */
export function readJobSettings(names) {
  const settings = readEnvironment(join(root, "deploy", ".env.backup"));
  const missing = names.filter((name) => !settings[name]);
  if (missing.length) throw Error("Set in deploy/.env.backup: " + missing.join(", "));
  return settings;
}

/** Remembers when a job last succeeded; watch.mjs warns when that is too long ago. */
export function recordSuccess(folder, job, now = new Date()) {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  writeFileSync(join(folder, job + ".json"), JSON.stringify({ at: now.toISOString() }));
}

export function lastSuccess(folder, job) {
  try {
    return Date.parse(JSON.parse(readFileSync(join(folder, job + ".json"), "utf8")).at);
  } catch {
    return null;
  }
}

/**
 * Tells an outside service that a job succeeded. It raises the alarm when this call stays
 * away, which also covers a server that is down. The address is a secret, so no message
 * contains it.
 */
export async function ping(url) {
  if (!url) return;
  try {
    // An address with a mistake: fetch would repeat it in the message, URL does not.
    const answer = await fetch(new URL(url), { signal: AbortSignal.timeout(10_000) });
    if (!answer.ok) throw Error("HTTP " + answer.status);
  } catch (error) {
    console.warn("The job succeeded, but its ping did not arrive: " + error.message);
  }
}

/** Runs `job` if the file was started directly, and not imported by a test. */
export async function main(moduleUrl, job) {
  if (!process.argv[1] || resolve(process.argv[1]) !== fileURLToPath(moduleUrl)) return;
  process.umask(0o077);
  try {
    await job();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
