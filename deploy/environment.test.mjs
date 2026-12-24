import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  environmentProblems,
  hasTelemetry,
  mailDisabled,
  readEnvironment,
} from "./environment.mjs";

const secret = () => randomBytes(32).toString("hex");
const good = () => ({
  POSTGRES_PASSWORD: secret(),
  RUNTIME_DB_PASSWORD: secret(),
  REDIS_PASSWORD: secret(),
  REDIS_CACHE_PASSWORD: secret(),
  JWT_SECRET: secret(),
  PAYMENT_WEBHOOK_SECRET: secret(),
  DATA_ENCRYPTION_KEY: secret(),
  COMPOSE_PROFILES: "telemetry",
  MONGO_ROOT_PASSWORD: secret(),
  MONGO_APP_PASSWORD: secret(),
  MAIL_PROVIDER: "smtp",
  MAIL_TOKEN_SECRET: secret(),
});

test("independent random secrets pass, with and without MongoDB and email", () => {
  assert.deepEqual(environmentProblems(good()), []);
  const small = {
    ...good(),
    COMPOSE_PROFILES: "",
    MONGO_ROOT_PASSWORD: "",
    MONGO_APP_PASSWORD: "",
    MAIL_PROVIDER: "disabled",
    MAIL_TOKEN_SECRET: "",
  };
  assert.deepEqual(environmentProblems(small), []);
});

test("weak, repeated and missing secrets are refused by name, never by value", () => {
  const env = good();
  for (const [name, value] of [
    ["POSTGRES_PASSWORD", "change-me"],
    ["REDIS_CACHE_PASSWORD", undefined],
    ["JWT_SECRET", "0".repeat(64)],
    ["DATA_ENCRYPTION_KEY", env.DATA_ENCRYPTION_KEY + "ab"],
    ["MONGO_APP_PASSWORD", secret().slice(1)],
    ["MAIL_TOKEN_SECRET", ""],
    // The same key in capitals is still the same key.
    ["REDIS_PASSWORD", env.POSTGRES_PASSWORD.toUpperCase()],
  ]) {
    const problems = environmentProblems({ ...env, [name]: value });
    assert.equal(problems.length, 1, name);
    assert.match(problems[0], new RegExp(`^${name} `));
    if (value) assert.ok(!problems[0].includes(value));
  }
});

test("MongoDB needs both its passwords and its profile", () => {
  assert.equal(environmentProblems({ ...good(), COMPOSE_PROFILES: "" }).length, 1);
  assert.equal(environmentProblems({ ...good(), MONGO_ROOT_PASSWORD: "" }).length, 1);
  assert.equal(hasTelemetry({ COMPOSE_PROFILES: "other,telemetry" }), true);
  assert.equal(hasTelemetry({}), false);
});

test("the example file is refused as it is", () => {
  const example = readEnvironment(
    new URL("./.env.prod.example", import.meta.url),
    "win32",
  );
  assert.equal(environmentProblems(example).length, 9);
  assert.equal(mailDisabled(example), true);
});

test("a file that others can read is refused", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "saas-env-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const file = join(folder, ".env.prod");
  writeFileSync(file, "JWT_SECRET='a b' # comment\n");
  chmodSync(file, 0o600);
  // Windows ignores the mode, so there the check itself cannot be tried.
  if (process.platform !== "win32") {
    assert.equal(readEnvironment(file).JWT_SECRET, "a b");
    chmodSync(file, 0o640);
    assert.throws(() => readEnvironment(file), /chmod 600/);
  }
  assert.equal(readEnvironment(file, "win32").JWT_SECRET, "a b");
});
