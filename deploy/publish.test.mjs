import { test } from "node:test";
import assert from "node:assert/strict";
import { pinned, publish } from "./publish.mjs";
import { components, releaseOverlay } from "./release.mjs";

const sha = "1".repeat(40);
const digest = "sha256:" + "d".repeat(64);
const env = { APP_DOMAIN: "app.saas.test", SITE_DOMAIN: "saas.test" };
const thirdParty = {
  postgres: "postgres:16-alpine",
  mongo: "mongo:7",
  redis: "redis:7-alpine",
  caddy: "caddy:2-alpine",
};

/** Answers like Docker after the images were pushed and pulled, and keeps every command. */
function fakeDocker({ failing } = {}) {
  const calls = [];
  const docker = (args, { input, read } = {}) => {
    calls.push(args.join(" "));
    if (failing && args.includes(failing)) throw Error("Failed: docker " + failing);
    if (!read) return undefined;
    if (args[0] === "image")
      return JSON.stringify([`old/name@${digest}`, args.at(-1).replace(/:[^:]+$/, "") + "@" + digest]);
    const { services } = JSON.parse(input);
    for (const [name, image] of Object.entries(thirdParty)) services[name] = { image };
    return JSON.stringify({ services });
  };
  return { docker, calls };
}
const options = { registry: "ghcr.io/Some-Owner/SaaS", sha, env };

test("the manifest has a digest for every image and is accepted by release.mjs", () => {
  const { docker } = fakeDocker();
  const manifest = publish(options, docker);
  assert.deepEqual(Object.keys(manifest.images).sort(), [...components].sort());
  assert.equal(manifest.images.backend, `ghcr.io/some-owner/saas/backend@${digest}`);
  assert.equal(manifest.images.postgres, `docker.io/library/postgres@${digest}`);
  assert.doesNotThrow(() => releaseOverlay(manifest, sha));
});

test("images are built from the production file, checked, and only then pushed", () => {
  const { docker, calls } = fakeDocker();
  publish(options, docker);
  assert.match(calls[0], /-f docker-compose\.prod\.yml -f - build backend frontend portal$/);
  assert.match(calls[1], /saas\/frontend:1{40} -rqF https:\/\/saas\.test /);
  assert.match(calls[2], /saas\/portal:1{40} -rqF https:\/\/app\.saas\.test /);
  assert.match(calls[3], / push backend frontend portal$/);
  assert.match(calls[4], / pull postgres mongo redis caddy$/);
});

test("a failed step gives no manifest", () => {
  for (const failing of ["build", "grep", "push", "pull", "inspect"]) {
    const { docker } = fakeDocker({ failing });
    assert.throws(() => publish(options, docker), new RegExp(failing));
  }
});

test("missing, local and example host names are refused before anything is built", () => {
  for (const wrong of [undefined, "", "localhost", "app.example.com", "https://app.saas.test"]) {
    const { docker, calls } = fakeDocker();
    assert.throws(
      () => publish({ ...options, env: { ...env, APP_DOMAIN: wrong } }, docker),
      /APP_DOMAIN/,
    );
    assert.equal(calls.length, 0);
  }
});

test("only a digest of the same image counts", () => {
  assert.equal(pinned("host:5000/a:1", [`host:5000/a@${digest}`]), `host:5000/a@${digest}`);
  assert.equal(pinned("owner/a:1", [`owner/a@${digest}`]), `docker.io/owner/a@${digest}`);
  assert.throws(() => pinned("postgres:16", [`other/postgres@${digest}`]), /postgres:16/);
  assert.throws(() => pinned("postgres:16", []), /No registry digest/);
});
