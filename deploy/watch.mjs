// Looks at the server once and posts to ALERT_WEBHOOK_URL when something is wrong, and
// again when it is over. deploy/systemd/saas-watch.timer runs it every minute. A server
// that is down cannot report itself: an outside uptime check must do that, see
// docs/deploy-vps.md.
import { mkdirSync, readFileSync, statfsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect } from "node:tls";
import { readEnvironment } from "./environment.mjs";
import {
  PSQL,
  compose,
  lastSuccess,
  main,
  readJobSettings,
  root,
  run,
  stateFolder,
} from "./server.mjs";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const REMIND_AFTER = 4 * HOUR;
/** A problem that comes and goes is one problem, not a message every minute. */
const OVER_AFTER = 5 * MINUTE;
const FAILED_HEALTH_CHECKS = 3;

/** Rows that wait longer than the backend ever needs. The mail queries skip closed cases. */
const WAITING = `SELECT json_build_object(
  'usage', (SELECT count(*) FROM usage_events
    WHERE state = 'PENDING' AND "occurredAt" < now() - interval '25 minutes'),
  'webhooks', (SELECT count(*) FROM webhook_outbox
    WHERE "sentAt" IS NULL AND "failedAt" IS NULL AND "nextAttempt" < now() - interval '5 minutes'),
  'codes', (SELECT count(*) FROM email_actions
    WHERE sent_at IS NULL AND "expiresAt" > now()
      AND (attempts >= 5 OR next_send_at < now() - interval '2 minutes')),
  'notices', (SELECT count(*) FROM notifications
    WHERE emailed_at IS NULL AND email_attempts > 0 AND created_at > now() - interval '24 hours'
      AND (email_attempts >= 5 OR email_next_at < now() - interval '5 minutes')));
`;

/** What is wrong at this moment. A measurement of null means that it could not be taken. */
export function findProblems(measured, now) {
  const problems = [];
  const add = (id, text, urgent = false) => problems.push({ id, text, urgent });

  if (measured.failedHealthChecks >= FAILED_HEALTH_CHECKS)
    add("health", `https://${measured.host}/api/v1/health does not answer`, true);
  for (const { host, ends } of measured.certificates) {
    const days = Math.floor((ends - now) / DAY);
    if (ends !== null && days < 14) add("certificate " + host, `Certificate of ${host}: ${days} days left`);
  }
  if (measured.disk > 80)
    add("disk", `The disk is ${Math.floor(measured.disk)}% full`, measured.disk > 90);

  if (measured.containers === null) add("docker", "Docker does not answer", true);
  for (const { service, state, status } of measured.containers ?? [])
    if (state === "restarting" || status.includes("(unhealthy)"))
      add("container " + service, `Container ${service} is ${state}: ${status}`, true);

  for (const [job, name, limit] of [
    ["backup", "backup", 8 * HOUR],
    ["restoreCheck", "restore check", 8 * DAY],
  ]) {
    const last = measured[job];
    if (last === null) add(job, `No ${name} has succeeded yet`);
    else if (now - last > limit)
      add(job, `The last good ${name} is ${Math.floor((now - last) / HOUR)} hours old`);
  }

  if (measured.waiting === null) add("database", "PostgreSQL does not answer", true);
  for (const [queue, text] of [
    ["usage", "calls are still open after 25 minutes and block the invoices of their month"],
    ["webhooks", "webhook events are waiting for more than 5 minutes"],
    ["codes", "emails with a code were not sent"],
    ["notices", "notification emails were not sent"],
  ]) {
    const rows = measured.waiting?.[queue] ?? 0;
    if (rows > 0) add(queue, `${rows} ${text}`);
  }
  return problems;
}

/**
 * Compares the problems with the ones already told. Returns the messages to send and what
 * to remember: a message when a problem starts, becomes urgent or is over, and a reminder
 * every four hours.
 */
export function nextMessages(told, problems, now) {
  const open = {};
  const messages = [];
  for (const { id, text, urgent } of problems) {
    const known = told[id];
    const worse = urgent && !known?.urgent;
    if (!known || worse || now - known.toldAt >= REMIND_AFTER) {
      const kind = !known || worse ? (urgent ? "URGENT" : "PROBLEM") : "STILL OPEN";
      messages.push(`${kind}: ${text}`);
      open[id] = { text, urgent: urgent || Boolean(known?.urgent), toldAt: now, seenAt: now };
    } else open[id] = { ...known, text, seenAt: now };
  }
  for (const [id, known] of Object.entries(told)) {
    if (open[id]) continue;
    if (now - known.seenAt >= OVER_AFTER) messages.push(`OVER: ${known.text}`);
    else open[id] = known;
  }
  return { open, messages };
}

async function answers(host) {
  try {
    const url = `https://${host}/api/v1/health`;
    return (await fetch(url, { signal: AbortSignal.timeout(10_000), redirect: "error" })).ok;
  } catch {
    return false;
  }
}

/** When the certificate of a host ends, also if it has ended already. */
function certificateEnd(host) {
  return new Promise((resolve) => {
    const options = { host, port: 443, servername: host, rejectUnauthorized: false };
    const socket = connect({ ...options, timeout: 10_000 }, () => {
      resolve(Date.parse(socket.getPeerCertificate().valid_to));
      socket.destroy();
    });
    const unknown = () => {
      resolve(null);
      socket.destroy();
    };
    socket.on("error", unknown);
    socket.on("timeout", unknown);
  });
}

/** Percent of the fuller one of the two disks that matter, counted like `df`. */
function diskUse() {
  const use = ["/", "/var/lib/docker"].map((path) => {
    try {
      const { blocks, bfree, bavail } = statfsSync(path);
      return (100 * (blocks - bfree)) / (blocks - bfree + bavail);
    } catch {
      return 0;
    }
  });
  return Math.max(...use);
}

function attempt(read) {
  try {
    return read();
  } catch (error) {
    console.error(error.message);
    return null;
  }
}

function containers() {
  const format = '{{.Label "com.docker.compose.service"}}|{{.State}}|{{.Status}}';
  const project = "label=com.docker.compose.project=saas-production";
  return run(["docker"], ["ps", "--all", "--filter", project, "--format", format])
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [service, state, status] = line.split("|");
      return { service, state, status };
    });
}

async function post(url, text) {
  const answer = await fetch(new URL(url), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!answer.ok) throw Error(`The alert was refused: HTTP ${answer.status}`);
}

await main(import.meta.url, async () => {
  const { ALERT_WEBHOOK_URL } = readJobSettings(["ALERT_WEBHOOK_URL"]);
  const { APP_DOMAIN, SITE_DOMAIN } = readEnvironment(join(root, "deploy", ".env.prod"));
  mkdirSync(stateFolder, { recursive: true, mode: 0o700 });
  const file = join(stateFolder, "watch.json");
  let known = { failedHealthChecks: 0, open: {} };
  try {
    known = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    // The first run.
  }

  const [healthy, ...ends] = await Promise.all([
    answers(APP_DOMAIN),
    ...[APP_DOMAIN, SITE_DOMAIN].map(certificateEnd),
  ]);
  const failedHealthChecks = healthy ? 0 : known.failedHealthChecks + 1;
  const now = Date.now();
  const problems = findProblems(
    {
      host: APP_DOMAIN,
      failedHealthChecks,
      certificates: [APP_DOMAIN, SITE_DOMAIN].map((host, i) => ({ host, ends: ends[i] })),
      disk: diskUse(),
      containers: attempt(containers),
      backup: lastSuccess(stateFolder, "backup"),
      restoreCheck: lastSuccess(stateFolder, "restore-check"),
      waiting: attempt(() =>
        JSON.parse(
          run(["docker"], compose("exec", "-T", "postgres", ...PSQL), { input: WAITING }),
        ),
      ),
    },
    now,
  );
  const { open, messages } = nextMessages(known.open, problems, now);
  // Remembered only once it was sent. After a failure the next run tries again.
  if (messages.length) await post(ALERT_WEBHOOK_URL, `${APP_DOMAIN}\n${messages.join("\n")}`);
  writeFileSync(file, JSON.stringify({ failedHealthChecks, open }));
});
