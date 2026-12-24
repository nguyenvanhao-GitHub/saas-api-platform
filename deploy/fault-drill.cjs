// Local fault injection only. Disconnect this process's TCP relays, never stop shared services.
const { createServer, connect } = require("node:net");
const { randomBytes, randomUUID } = require("node:crypto");
const { once } = require("node:events");
const assert = require("node:assert/strict");
const { setTimeout: sleep } = require("node:timers/promises");
const path = require("node:path");
const req = require("node:module").createRequire(
  path.resolve(__dirname, "../saas-api-platform-backend/package.json"),
);
const host = "127.0.0.1";
async function relay(port) {
  const sockets = new Set();
  let enabled = true;
  const server = createServer((socket) => {
    if (!enabled) {
      socket.destroy();
      return;
    }
    const target = connect(port, host);
    const close = () => {
      socket.destroy();
      target.destroy();
      sockets.delete(socket);
    };
    sockets.add(socket);
    for (const end of [socket, target]) {
      end.once("error", close);
      end.once("close", close);
    }
    socket.pipe(target).pipe(socket);
  });
  server.listen(0, host);
  await once(server, "listening");
  return {
    port: server.address().port,
    block() {
      enabled = false;
      for (const socket of sockets) socket.destroy();
    },
    resume() {
      enabled = true;
    },
    stop() {
      this.block();
      server.close();
    },
  };
}
async function until(verify, label) {
  const start = Date.now();
  do {
    if (await verify()) return Date.now() - start;
    await sleep(150);
  } while (Date.now() - start < 20000);
  throw Error("Timeout: " + label);
}
async function run() {
  const db = new URL(process.env.E2E_DATABASE_URL);
  const redisPort = Number(process.env.E2E_REDIS_PORT);
  if (
    process.env.NODE_ENV === "production" ||
    db.hostname !== host ||
    !["postgres:", "postgresql:"].includes(db.protocol) ||
    !db.port ||
    !["", "?schema=public"].includes(db.search) ||
    db.pathname !== "/saas_api_platform_test" ||
    ![16379, 16380].includes(redisPort)
  )
    throw Error("Dedicated localhost test services required");
  const pg = await relay(Number(db.port)),
    redis = await relay(redisPort);
  db.port = String(pg.port);
  Object.assign(process.env, {
    NODE_ENV: "production",
    DATABASE_URL: db.href,
    REDIS_HOST: host,
    REDIS_PASSWORD: "",
    REDIS_PORT: String(redis.port),
    JWT_SECRET: randomBytes(36).toString("hex"),
    PAYMENT_WEBHOOK_SECRET: randomBytes(32).toString("hex"),
    DATA_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
    THROTTLE_ENABLED: "true",
    MAIL_PROVIDER: "disabled",
    LOCAL_MAILBOX: "false",
    ADMIN_TOTP_SECRETS: "{}",
    PAYMENTS_SANDBOX: "false",
    PAYMENTS_ENABLED: "false",
    OUTBOUND_ALLOW_PRIVATE_HOSTS: "",
    MONGODB_URI: "",
    TRUST_PROXY_HOPS: "0",
  });
  let app;
  try {
    const { NestFactory } = req("@nestjs/core");
    const { AppModule } = req("./dist/app.module");
    const { configureApp } = req("./dist/main");
    const { RedisService } = req("./dist/shared/redis/redis.service");
    const { RedisTokenBucketLimiter } = req(
      "./dist/modules/gateway/infrastructure/redis-token-bucket.limiter",
    );
    app = await NestFactory.create(AppModule, {
      logger: false,
      bodyParser: false,
      abortOnError: false,
    });
    configureApp(app);
    await app.listen(0, host);
    const root = (await app.getUrl()) + "/api/v1/";
    const status = async (path, options = {}) => {
      const res = await fetch(root + path, {
        signal: AbortSignal.timeout(5000),
        ...options,
      });
      await res.arrayBuffer();
      return res.status;
    };
    const sessions = app.get(RedisService);
    const limiter = new RedisTokenBucketLimiter(sessions);
    const marker = randomUUID();
    const critical = async () => sessions.isTokenBlacklisted(marker);
    await sessions.blacklistToken(marker, 120);
    assert.equal(await critical(), true);
    assert.equal((await limiter.consume(marker, 1)).allowed, true);
    assert.equal(await status("health"), 200);
    for (const [name, channel] of [
      ["redis", redis],
      ["postgres", pg],
    ]) {
      channel.block();
      let detected;
      try {
        detected = await until(
          async () => (await status("health")) === 503,
          name + " down",
        );
        assert.equal(await status("live"), 200);
        if (name === "redis") {
          const unavailable = (e) => e.getStatus?.() === 503;
          await assert.rejects(critical(), unavailable);
          await assert.rejects(
            sessions.setIfAbsent("lock:mfa:" + marker, "x", 30),
            unavailable,
          );
          await assert.rejects(limiter.consume(marker, 1), unavailable);
        }
      } finally {
        channel.resume();
      }
      const recovered = await until(
        async () => (await status("health")) === 200,
        name + " recovery",
      );
      assert.equal(await critical(), true);
      if (name === "redis")
        assert.equal((await limiter.consume(marker, 1)).allowed, false);
      console.log(
        JSON.stringify({
          name,
          detectedMs: detected,
          recoveredMs: recovered,
          live: 200,
          unavailable: 503,
          healthy: 200,
          revocationPreserved: true,
        }),
      );
    }
  } finally {
    redis.resume();
    pg.resume();
    try {
      await app?.close();
    } finally {
      redis.stop();
      pg.stop();
    }
  }
}
run().catch((e) => {
  console.error(
    "Fault drill failed",
    e.name,
    e.code ?? "",
    e.message?.startsWith("Timeout:") ? e.message : "",
  );
  process.exitCode = 1;
});
