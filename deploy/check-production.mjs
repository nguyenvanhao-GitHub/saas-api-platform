// Always use the example file, disposable secrets and an isolated Compose project.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const cwd = fileURLToPath(new URL("..", import.meta.url));
const project = "saas-drill-" + randomBytes(8).toString("hex");
const env = {
  ...process.env,
  MAIL_PROVIDER: "disabled",
  GMAIL_USER: "",
  GMAIL_APP_PASSWORD: "",
  MAIL_TOKEN_SECRET: "",
  ADMIN_TOTP_SECRETS: "{}",
};
// The example file switches MongoDB on; a shell setting would win over it.
delete env.COMPOSE_PROFILES;
for (const key of [
  "POSTGRES_PASSWORD",
  "RUNTIME_DB_PASSWORD",
  "MONGO_APP_PASSWORD",
  "MONGO_ROOT_PASSWORD",
  "REDIS_PASSWORD",
  "REDIS_CACHE_PASSWORD",
  "JWT_SECRET",
  "PAYMENT_WEBHOOK_SECRET",
  "DATA_ENCRYPTION_KEY",
])
  env[key] = randomBytes(32).toString("hex");
function docker(args, input, overrides = {}) {
  const result = spawnSync("docker", args, {
    cwd,
    env: { ...env, ...overrides },
    encoding: "utf8",
    input,
    timeout: 180000,
    windowsHide: true,
  });
  if (result.status !== 0) {
    const message = (result.stderr || "")
      .split("\n")
      .filter((line) =>
        /error|failed|unhealthy|denied|not found|timeout|P[0-9]{4}|unknown|refused/i.test(
          line,
        ),
      )
      .slice(-4)
      .join(" ")
      .replace(/\S*:\/\/\S*|[a-f0-9]{24,}/gi, "[redacted]");
    throw Error(
      "Failed Docker " +
        args[0] +
        ", status " +
        result.status +
        " " +
        message.slice(0, 350),
    );
  }
  return result.stdout.trim();
}
const compose = (args, input, overrides) =>
  docker(
    [
      "compose",
      "-p",
      project,
      "--env-file",
      "deploy/.env.prod.example",
      "-f",
      "docker-compose.prod.yml",
      ...args,
    ],
    input,
    overrides,
  );
const render = (overrides) =>
  JSON.parse(compose(["config", "--format", "json"], undefined, overrides));
const rendered = render();
const s = rendered.services;
assert.equal(rendered.name, project);
assert.equal(rendered.networks.data.internal, true);
for (const service of [
  "postgres",
  "redis",
  "redis-cache",
  "mongo",
  "migrate",
  "backend",
  "frontend",
  "portal",
]) {
  assert.equal(s[service].ports?.length ?? 0, 0);
  assert.deepEqual(
    Object.keys(s[service].networks).sort(),
    service === "backend"
      ? ["data", "edge"]
      : ["frontend", "portal"].includes(service)
        ? ["edge"]
        : ["data"],
  );
}
for (const volume of Object.values(rendered.volumes)) {
  assert.ok(!volume.external && volume.name.startsWith(project + "_"));
}
const backend = s.backend.environment;
assert.ok(new URL(backend.DATABASE_URL).username === "saas_runtime");
assert.ok(!JSON.stringify(s.backend).includes(env.POSTGRES_PASSWORD));
assert.ok(!JSON.stringify(s.backend).includes(env.MONGO_ROOT_PASSWORD));
assert.ok(backend.REDIS_PASSWORD === env.REDIS_PASSWORD);
assert.ok(
  backend.REDIS_CACHE_HOST === "redis-cache" &&
    backend.REDIS_CACHE_PASSWORD === env.REDIS_CACHE_PASSWORD &&
    backend.DATA_ENCRYPTION_KEY === env.DATA_ENCRYPTION_KEY,
);
// Only the cache may drop keys: the other Redis holds sessions and revoked tokens.
for (const [service, limit] of [
  ["redis", /--maxmemory 200mb --maxmemory-policy noeviction/],
  ["redis-cache", /--maxmemory 256mb --maxmemory-policy allkeys-lru/],
])
  assert.match(s[service].command.join(" "), limit);
// Without a limit the kernel picks what to stop when memory runs out, maybe PostgreSQL.
let memory = 0;
for (const [service, { mem_limit: limit }] of Object.entries(s)) {
  assert.ok(Number(limit) > 0, service + " needs a memory limit");
  // It has ended before the backend starts.
  if (service !== "migrate") memory += Number(limit);
}
assert.ok(memory <= 3.6 * 1024 ** 3, "The limits must fit a server with 4 GB");
assert.ok(
  backend.NODE_ENV === "production" &&
    backend.PAYMENTS_ENABLED === "false" &&
    backend.PAYMENTS_SANDBOX === "false",
);
assert.equal(
  s.backend.depends_on.migrate.condition,
  "service_completed_successfully",
);
assert.ok(!s["sample-upstream"]);
const withoutMongo = render({
  COMPOSE_PROFILES: "",
  MONGO_ROOT_PASSWORD: "",
  MONGO_APP_PASSWORD: "",
}).services;
assert.ok(s.mongo && !withoutMongo.mongo);
assert.ok(
  backend.MONGODB_URI && !withoutMongo.backend.environment.MONGODB_URI,
);
console.log(
  "Production template: internal data network, independent credentials and separated migration job verified.",
);
if (process.argv.includes("--drill")) {
  const container = docker([
    "compose",
    "-f",
    "docker-compose.yml",
    "ps",
    "-q",
    "backend",
  ]).split(/\r?\n/)[0];
  const tag =
    process.env.DRILL_BACKEND_IMAGE ||
    docker(["inspect", "--format", "{{.Config.Image}}", container]);
  const image = docker(["image", "inspect", "--format", "{{.Id}}", tag]);
  if (!/^(sha256:)?[a-f0-9]{12,64}$/.test(image))
    throw Error("Start the development backend image before the data drill.");
  const network = rendered.networks.data.name;
  assert.ok(network.startsWith(project + "_"));
  try {
    console.log("Starting disposable PostgreSQL, both Redis and MongoDB...");
    compose([
      "up",
      "-d",
      "--no-build",
      "--wait",
      "--wait-timeout",
      "135",
      "postgres",
      "redis",
      "redis-cache",
      "mongo",
    ]);
    const pg = (sql) =>
      compose(
        [
          "exec",
          "-T",
          "postgres",
          "psql",
          "-v",
          "ON_ERROR_STOP=1",
          "-U",
          "postgres",
          "-d",
          "saas_api_platform",
          "-XAt",
        ],
        sql,
      );
    pg(
      "CREATE ROLE saas_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '" +
        env.RUNTIME_DB_PASSWORD +
        "';",
    );
    console.log("Applying migrations and runtime grants...");
    const mount = fileURLToPath(
      new URL("./runtime-grants.sql", import.meta.url),
    );
    env.DATABASE_URL = s.migrate.environment.DATABASE_URL;
    docker([
      "run",
      "--rm",
      "--network",
      network,
      "--env",
      "DATABASE_URL",
      "--mount",
      "type=bind,src=" + mount + ",dst=/tmp/runtime-grants.sql,readonly",
      image,
      ...s.migrate.command,
    ]);
    const result = pg(
      "SELECT has_table_privilege('saas_runtime','users','INSERT'), has_table_privilege('saas_runtime','audit_logs','UPDATE'), has_table_privilege('saas_runtime','_prisma_migrations','UPDATE');",
    );
    assert.equal(result, "t|f|f");
    for (const [service, policy] of [
      ["redis", "noeviction"],
      ["redis-cache", "allkeys-lru"],
    ]) {
      assert.ok(
        compose(["exec", "-T", service, "redis-cli", "ping"]).includes("NOAUTH"),
      );
      const script =
        'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli config get maxmemory-policy';
      assert.ok(
        compose(["exec", "-T", service, "sh", "-c", script]).includes(policy),
      );
    }
    for (const key of ["DATABASE_URL", "MONGODB_URI", "REDIS_PASSWORD"])
      env[key] = backend[key];
    const probe = `const {Client}=require('pg'), Redis=require('ioredis'), mongoose=require('mongoose');
   async function check(){
    const pg=new Client({connectionString:process.env.DATABASE_URL});
    await pg.connect(); await pg.query('SELECT id FROM users LIMIT 1');await pg.end();
    const redis=new Redis({host:'redis',password:process.env.REDIS_PASSWORD,maxRetriesPerRequest:1});
    if(await redis.ping()!=='PONG')throw Error();await redis.quit();
    const conn=await mongoose.createConnection(process.env.MONGODB_URI,{serverSelectionTimeoutMS:10000}).asPromise();
    await conn.db.collection('drill').insertOne({ok:true});await conn.close();
    const guest=await mongoose.createConnection('mongodb://mongo:27017/saas_api_telemetry',{serverSelectionTimeoutMS:10000}).asPromise();
    try{await guest.db.collection('drill').findOne();throw Error()}catch(e){if(e.code!==13)throw e}finally{await guest.close()}
   } check().catch(()=>process.exit(1));`;
    docker(
      [
        "run",
        "--rm",
        "--network",
        network,
        "-i",
        "--env",
        "DATABASE_URL",
        "--env",
        "MONGODB_URI",
        "--env",
        "REDIS_PASSWORD",
        image,
        "node",
      ],
      probe,
    );
    console.log(
      "Booting the API with a disposable operator and restricted database login...",
    );
    pg(
      "ALTER DATABASE saas_api_platform SET saas.drill_id TO '" +
        project +
        "';",
    );
    const applicationEnv = { ...backend, DRILL_ID: project };
    docker(
      [
        "run",
        "--rm",
        "--network",
        network,
        "-i",
        ...Object.keys(applicationEnv).flatMap((key) => ["--env", key]),
        image,
        "node",
        "--input-type=commonjs",
      ],
      readFileSync(new URL("./drill-runtime.cjs", import.meta.url), "utf8"),
      applicationEnv,
    );
    console.log(
      "Verified API health, registration, administrator bootstrap, TOTP rotation and revocation.",
    );
    console.log(
      "Verified PostgreSQL runtime permissions, authenticated Redis and MongoDB, and denial of anonymous data access.",
    );
  } finally {
    compose(["down", "--volumes", "--timeout", "10"]);
    console.log("Removed disposable project and volumes.");
  }
}
