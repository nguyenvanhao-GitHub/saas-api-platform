import assert from "node:assert/strict";
import { test } from "node:test";
import { unreviewed } from "./check-dependencies.mjs";

const report = (...via) => ({ vulnerabilities: { pkg: { name: "pkg", via } } });
const advisory = (severity) => ({ severity, title: "Bad", url: "https://github.com/advisories/GHSA-1" });
const accepted = { "GHSA-1": { reason: "not used", until: "2027-01-31" } };

test("a new high or critical advisory stops the build, a moderate one does not", () => {
  assert.deepEqual(unreviewed(report(advisory("critical")), {}), ["critical pkg GHSA-1: Bad"]);
  assert.equal(unreviewed(report(advisory("high")), {}).length, 1);
  assert.deepEqual(unreviewed(report(advisory("moderate"), "other-package"), {}), []);
});

test("a reviewed advisory passes until its review runs out", () => {
  const found = report(advisory("high"));
  assert.deepEqual(unreviewed(found, accepted, new Date("2027-01-31T12:00:00Z")), []);
  assert.match(unreviewed(found, accepted, new Date("2027-02-01T00:00:00Z"))[0], /ran out on 2027-01-31/);
});

test("a failed audit is an error, not a pass", () => {
  assert.throws(() => unreviewed({ message: "registry unreachable" }), /registry unreachable/);
});
