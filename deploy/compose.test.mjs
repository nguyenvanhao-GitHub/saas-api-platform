// The production compose file against the settings it must know. Needs the docker command,
// but no running Docker.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const production = read("docker-compose.prod.yml");

function render(overrides = {}) {
  const { COMPOSE_PROFILES, COMPOSE_PROJECT_NAME, ...env } = process.env;
  const result = spawnSync(
    "docker",
    [
      "compose",
      "--env-file",
      "deploy/.env.prod.example",
      "-f",
      "docker-compose.prod.yml",
      "config",
      "--format",
      "json",
    ],
    {
      cwd: fileURLToPath(root),
      env: { ...env, ...overrides },
      encoding: "utf8",
      windowsHide: true,
    },
  );
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

/** Names of the settings the backend validates when it starts. */
const settings = [
  ...read("saas-api-platform-backend/src/config/env.validation.ts").matchAll(
    /^ {4}([A-Z][A-Z0-9_]+): z\b/gm,
  ),
].map((match) => match[1]);

test("the production project never shares a name with the development one", () => {
  assert.equal(render().name, "saas-production");
  // Without a name, Compose uses the one of the folder.
  assert.doesNotMatch(read("docker-compose.yml"), /^name:/m);
});

test("every setting of the backend reaches its container", () => {
  assert.ok(settings.length > 40);
  // Production refuses to start with any other than the default of these.
  const fixed = [
    "THROTTLE_ENABLED",
    "LOCAL_MAILBOX",
    "OUTBOUND_ALLOW_PRIVATE_HOSTS",
  ];
  const passed = Object.keys(render().services.backend.environment);
  assert.deepEqual(
    settings.filter((name) => !passed.includes(name)),
    fixed,
  );
});

test("the example files name every setting", () => {
  const named = (text) =>
    [...text.matchAll(/^(?:# )?([A-Z][A-Z0-9_]+)=/gm)].map((match) => match[1]);
  const local = named(read("saas-api-platform-backend/.env.example"));
  assert.deepEqual(
    settings.filter((name) => !local.includes(name)),
    [],
  );
  const server = named(read("deploy/.env.prod.example"));
  const used = [...production.matchAll(/(?<!\$)\$\{([A-Z0-9_]+)/g)].map((match) => match[1]);
  assert.deepEqual(
    used.filter((name) => !server.includes(name)),
    [],
  );
  assert.deepEqual(
    server.filter((name) => !used.includes(name)),
    ["COMPOSE_PROFILES"],
  );
});

test("values of deploy/.env.prod arrive unchanged", () => {
  const { environment } = render({
    USD_VND_RATE: "26000",
    LOG_LEVEL: "warn",
    INVOICING_ENABLED: "true",
    SMTP_PORT: "465",
  }).services.backend;
  assert.equal(environment.USD_VND_RATE, "26000");
  assert.equal(environment.LOG_LEVEL, "warn");
  assert.equal(environment.INVOICING_ENABLED, "true");
  assert.equal(environment.SMTP_PORT, "465");
  assert.equal(environment.REDIS_CACHE_PASSWORD, "change-me-redis-cache");
  assert.equal(environment.DATA_ENCRYPTION_KEY, "change-me-before-deploy");
});

test("MongoDB and its address appear only with the telemetry profile", () => {
  const on = render().services;
  assert.ok(on.mongo);
  assert.equal(
    on.backend.environment.MONGODB_URI,
    "mongodb://saas_telemetry:change-me-telemetry@mongo:27017/saas_api_telemetry?authSource=saas_api_telemetry",
  );
  const off = render({
    COMPOSE_PROFILES: "",
    MONGO_ROOT_PASSWORD: "",
    MONGO_APP_PASSWORD: "",
  }).services;
  assert.equal(off.mongo, undefined);
  assert.equal(off.backend.environment.MONGODB_URI, "");
  assert.equal(off.backend.depends_on.mongo, undefined);
});
