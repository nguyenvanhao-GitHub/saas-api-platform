// The rules of watch.mjs with a clock in the test's hands. What it measures needs a server.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findProblems, nextMessages } from "./watch.mjs";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const now = Date.parse("2027-01-15T10:00:00Z");

const healthy = {
  host: "app.example.com",
  failedHealthChecks: 0,
  certificates: [
    { host: "app.example.com", ends: now + 60 * DAY },
    { host: "example.com", ends: now + 60 * DAY },
  ],
  disk: 40,
  containers: [
    { service: "backend", state: "running", status: "Up 2 days (healthy)" },
    { service: "migrate", state: "exited", status: "Exited (0) 2 days ago" },
  ],
  backup: now - 6 * HOUR,
  restoreCheck: now - 7 * DAY,
  waiting: { usage: 0, webhooks: 0, codes: 0, notices: 0 },
};
const ids = (changes) =>
  findProblems({ ...healthy, ...changes }, now).map(({ id, urgent }) => (urgent ? `${id}!` : id));

test("a healthy server has no problems", () => {
  assert.deepEqual(ids({}), []);
});

test("the health check has to fail three times in a row", () => {
  assert.deepEqual(ids({ failedHealthChecks: 2 }), []);
  assert.deepEqual(ids({ failedHealthChecks: 3 }), ["health!"]);
});

test("each limit is where the documentation says", () => {
  assert.deepEqual(ids({ disk: 80 }), []);
  assert.deepEqual(ids({ disk: 81 }), ["disk"]);
  assert.deepEqual(ids({ disk: 90 }), ["disk"]);
  assert.deepEqual(ids({ disk: 91 }), ["disk!"]);

  const ending = (days) => ids({ certificates: [{ host: "example.com", ends: now + days * DAY }] });
  assert.deepEqual(ending(14), []);
  assert.deepEqual(ending(13.9), ["certificate example.com"]);
  assert.deepEqual(ending(-1), ["certificate example.com"]);

  assert.deepEqual(ids({ backup: now - 8 * HOUR }), []);
  assert.deepEqual(ids({ backup: now - 9 * HOUR }), ["backup"]);
  assert.deepEqual(ids({ restoreCheck: now - 8 * DAY }), []);
  assert.deepEqual(ids({ restoreCheck: now - 9 * DAY }), ["restoreCheck"]);
});

test("a backup that never succeeded is a problem", () => {
  assert.deepEqual(ids({ backup: null, restoreCheck: null }), ["backup", "restoreCheck"]);
});

test("containers that restart or are unhealthy are named, a finished migration is not", () => {
  const problems = findProblems(
    {
      ...healthy,
      containers: [
        ...healthy.containers,
        { service: "redis", state: "restarting", status: "Restarting (1) 5 seconds ago" },
        { service: "portal", state: "running", status: "Up 3 minutes (unhealthy)" },
      ],
    },
    now,
  );
  assert.deepEqual(
    problems.map(({ text }) => text),
    [
      "Container redis is restarting: Restarting (1) 5 seconds ago",
      "Container portal is running: Up 3 minutes (unhealthy)",
    ],
  );
});

test("every queue that waits too long is reported with its number of rows", () => {
  const waiting = { usage: 1, webhooks: 2, codes: 3, notices: 4 };
  const texts = findProblems({ ...healthy, waiting }, now).map(({ text }) => text);
  assert.deepEqual(
    texts.map((text) => Number(text.split(" ")[0])),
    [1, 2, 3, 4],
  );
});

test("no answer from Docker or PostgreSQL is a problem, no certificate is not", () => {
  const certificates = [{ host: "app.example.com", ends: null }];
  assert.deepEqual(ids({ containers: null, waiting: null, certificates }), ["docker!", "database!"]);
});

/** Plays problems minute by minute and returns "minute: message" for everything sent. */
function play(minutes, problemsAt) {
  let open = {};
  const sent = [];
  for (let minute = 0; minute <= minutes; minute++) {
    const next = nextMessages(open, problemsAt(minute), now + minute * MINUTE);
    open = next.open;
    sent.push(...next.messages.map((message) => `${minute}: ${message}`));
  }
  return sent;
}
const disk = (percent) => [{ id: "disk", text: `${percent}%`, urgent: percent > 90 }];

test("a problem is told once, repeated every four hours and closed when it is over", () => {
  assert.deepEqual(
    play(600, (minute) => (minute >= 10 && minute < 500 ? disk(85) : [])),
    ["10: PROBLEM: 85%", "250: STILL OPEN: 85%", "490: STILL OPEN: 85%", "504: OVER: 85%"],
  );
});

test("a problem that gets urgent is told at once, and only once", () => {
  assert.deepEqual(
    play(60, (minute) => (minute < 10 ? disk(85) : disk(minute % 2 ? 90 : 91))),
    ["0: PROBLEM: 85%", "10: URGENT: 91%"],
  );
});

test("a problem that comes and goes is one problem", () => {
  assert.deepEqual(
    play(60, (minute) => (minute < 30 && minute % 4 === 0 ? disk(85) : [])),
    ["0: PROBLEM: 85%", "33: OVER: 85%"],
  );
});

test("one problem does not hide another", () => {
  const other = { id: "docker", text: "Docker does not answer", urgent: true };
  assert.deepEqual(
    play(3, (minute) => (minute < 2 ? disk(85) : [...disk(85), other])),
    ["0: PROBLEM: 85%", "2: URGENT: Docker does not answer"],
  );
});
