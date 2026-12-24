// Read from stdin by check-production.mjs in a one-use, internal-only container.
// This script rejects databases without the per-drill marker set by its parent.
const { spawn, execFileSync } = require("node:child_process");
const { once } = require("node:events");
const { randomBytes } = require("node:crypto");
const { setTimeout: pause } = require("node:timers/promises");
const { Client } = require("pg");
const { Secret, TOTP } = require("otpauth");
const { env } = process;
let stage = "registration";
let step = "disposable environment";
let server;

function check(condition) {
  if (!condition) throw Error("Check failed");
}

async function request(path, status, body, headers = {}) {
  step = path + " expected HTTP " + status;
  const response = await fetch("http://127.0.0.1:3000/api/v1/" + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", ...headers },
    body: body && JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (response.status !== status) {
    step += ", received " + response.status;
    throw Error("HTTP");
  }
  return {
    result: await response.json(),
    cookie: response.headers.get("set-cookie"),
  };
}
async function boot() {
  step = "API readiness";
  server = spawn(process.execPath, ["dist/main"], { stdio: "ignore" });
  for (let attempt = 0; attempt < 60; attempt++) {
    check(server.exitCode === null);
    try {
      if ((await request("health", 200)).result.data.status === "UP") return;
    } catch {
      // Startup, including the first connections to the three stores, may take time.
    }
    await pause(500);
  }
  throw Error("Startup timed out");
}
async function stop() {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  const stopped = once(server, "exit");
  server.kill("SIGTERM");
  const kill = setTimeout(() => server.kill("SIGKILL"), 7000);
  try {
    await stopped;
  } finally {
    clearTimeout(kill);
  }
}

async function drill() {
  check(/^saas-drill-[a-f0-9]{16}$/.test(env.DRILL_ID));
  check(new URL(env.DATABASE_URL).hostname === "postgres");
  check(env.NODE_ENV === "production" && env.MAIL_PROVIDER === "disabled");
  check(env.PAYMENTS_ENABLED === "false" && env.PAYMENTS_SANDBOX === "false");
  const pg = new Client({ connectionString: env.DATABASE_URL });
  await pg.connect();
  try {
    const fixture = await pg.query(
      "SELECT current_setting('saas.drill_id',true) AS id, current_user AS role, (SELECT count(*) FROM users) AS users",
    );
    const row = fixture.rows[0];
    check(
      row.id === env.DRILL_ID &&
        row.role === "saas_runtime" &&
        row.users === "0",
    );
    const login = {
      email: "operator@example.test",
      password: randomBytes(18).toString("hex") + "A9",
    };
    const me = (token, status) =>
      request("auth/me", status, undefined, {
        Authorization: "Bearer " + token,
      });
    await boot();
    const registered = await request("auth/register", 201, {
      ...login,
      fullName: "Temporary operator",
    });
    const initial = registered.result.data.accessToken;
    await me(initial, 200);
    await stop();

    // Simulate a previously verified synthetic fixture. No email is sent.
    step = "fixture and first administrator";
    const updated = await pg.query(
      "UPDATE users SET verified_at = NOW() WHERE email = $1 RETURNING id",
      [login.email],
    );
    check(updated.rowCount === 1);
    const id = updated.rows[0].id;
    const enroll = () => {
      const secret = new Secret({ size: 20 });
      env.ADMIN_TOTP_SECRETS = JSON.stringify({ [id]: secret.base32 });
      return new TOTP({ secret });
    };
    const otp = enroll();
    for (const flag of ["--check", "--apply"]) {
      execFileSync(
        process.execPath,
        ["dist/operations/admin-access.js", "first", id, flag],
        { stdio: "ignore", timeout: 15000 },
      );
    }
    await boot();
    await me(initial, 401);
    const challenge = await request("auth/login", 401, login);
    check(challenge.result.code === "MFA_REQUIRED");
    stage = "administrator login";
    const timestamp = Date.now();
    const proof = { ...login, otp: otp.generate({ timestamp }) };
    const session = await request("auth/login", 200, proof);
    check(
      /;\s*Secure/i.test(session.cookie) &&
        /;\s*HttpOnly/i.test(session.cookie),
    );
    const cookie = session.cookie.split(";")[0];
    await me(session.result.data.accessToken, 200);
    check(
      (await request("auth/login", 401, proof)).result.code === "MFA_INVALID",
    );
    await stop();

    stage = "device replacement";
    const replacement = enroll();
    await boot();
    await me(session.result.data.accessToken, 401);
    await request("auth/refresh-token", 401, {}, { Cookie: cookie });
    // Replay protection reserves a step per account, even across enrollment changes.
    const nextStep = (Math.floor(timestamp / 30000) + 1) * 30000;
    if (Date.now() < nextStep) await pause(nextStep - Date.now() + 100);
    const restored = await request("auth/login", 200, {
      ...login,
      otp: replacement.generate(),
    });
    await me(restored.result.data.accessToken, 200);
  } finally {
    await stop();
    await pg.end();
  }
}

drill().catch(() => {
  console.error("Runtime drill failed during " + stage + " at " + step);
  process.exitCode = 1;
});
