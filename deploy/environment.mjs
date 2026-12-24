// Reads the env files of the server and finds mistakes in deploy/.env.prod before they
// reach production. Messages name settings and never contain a value.
import { readFileSync, statSync } from "node:fs";
import { parseEnv } from "node:util";

const SECRETS = [
  "POSTGRES_PASSWORD",
  "RUNTIME_DB_PASSWORD",
  "REDIS_PASSWORD",
  "REDIS_CACHE_PASSWORD",
  "JWT_SECRET",
  "PAYMENT_WEBHOOK_SECRET",
  "DATA_ENCRYPTION_KEY",
];
const MONGO_SECRETS = ["MONGO_ROOT_PASSWORD", "MONGO_APP_PASSWORD"];

/** The settings of a file that holds secrets, so nobody else on the server may read it. */
export function readEnvironment(file, platform = process.platform) {
  const env = parseEnv(readFileSync(file, "utf8"));
  // Windows has no such permissions and always reports the file as readable.
  if (platform !== "win32" && statSync(file).mode & 0o077)
    throw Error(`Other users can read ${file}. Run: chmod 600 ${file}`);
  return env;
}

export const hasTelemetry = (env) =>
  (env.COMPOSE_PROFILES ?? "").split(",").includes("telemetry");

export const mailDisabled = (env) =>
  !["gmail", "smtp"].includes(env.MAIL_PROVIDER);

/** What must be corrected before a release. */
export function environmentProblems(env) {
  const problems = [];
  const names = [...SECRETS];
  if (hasTelemetry(env)) names.push(...MONGO_SECRETS);
  else if (MONGO_SECRETS.some((name) => env[name]))
    problems.push(
      "MongoDB has passwords but is off: add telemetry to COMPOSE_PROFILES or empty them",
    );
  if (!mailDisabled(env)) names.push("MAIL_TOKEN_SECRET");

  const owners = new Map();
  for (const name of names) {
    const value = (env[name] ?? "").toLowerCase();
    // 64 random digits practically always contain more than ten different ones.
    if (!/^[a-f0-9]{64,}$/.test(value) || new Set(value).size < 10)
      problems.push(`${name} is not a value from openssl rand -hex 32`);
    else if (owners.has(value))
      problems.push(`${name} is the same as ${owners.get(value)}`);
    else owners.set(value, name);
  }
  if (env.DATA_ENCRYPTION_KEY?.length > 64)
    problems.push("DATA_ENCRYPTION_KEY must have exactly 64 characters");
  return problems;
}
