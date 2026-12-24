import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { components, releaseOverlay, commands } from "./release.mjs";
const sha = "1".repeat(40);
const images = Object.fromEntries(
  components.map((name) => [
    name,
    "registry.example.test/saas/" + name + "@sha256:" + "d".repeat(64),
  ]),
);
test("rejects incorrect commit, missing artifact, mutable tags and command interpolation", () => {
  assert.throws(() => releaseOverlay({ sha, images }, "a".repeat(40)));
  for (const frontend of [
    undefined,
    "frontend:latest",
    "x@sha256:123",
    "$FRONTEND_IMAGE",
  ]) {
    assert.throws(() =>
      releaseOverlay({ sha, images: { ...images, frontend } }, sha),
    );
  }
  assert.throws(() => commands("--unknown"));
});
test("MongoDB may be missing from a manifest only where it is switched off", () => {
  const { mongo, ...others } = images;
  const manifest = { sha, images: others };
  assert.throws(() => releaseOverlay(manifest, sha), /mongo/);
  assert.equal(releaseOverlay(manifest, sha, false).services.mongo, undefined);
  const mutable = { sha, images: { ...others, mongo: "mongo:7" } };
  assert.throws(() => releaseOverlay(mutable, sha, false), /mongo/);
  assert.equal(
    releaseOverlay({ sha, images }, sha, false).services.mongo.image,
    mongo,
  );
});
test("a release ends by loading the new Caddyfile", () => {
  assert.deepEqual(commands("--apply").at(-1), [
    "exec",
    "-T",
    "caddy",
    "caddy",
    "reload",
    "--config",
    "/etc/caddy/Caddyfile",
  ]);
});
test("application rollback cannot start databases or execute migrations", () => {
  const steps = commands("--rollback-app");
  assert.ok(steps.at(-1).includes("--no-deps"));
  for (const step of steps) {
    assert.ok(
      !step.some((arg) =>
        [
          "migrate",
          "postgres",
          "redis",
          "redis-cache",
          "mongo",
          "down",
          "--build",
        ].includes(arg),
      ),
    );
  }
});
test("Compose uses exactly the pinned images, including the same backend for migrations", () => {
  const overlay = releaseOverlay({ sha, images }, sha);
  const result = spawnSync(
    "docker",
    [
      "compose",
      "--env-file",
      "deploy/.env.prod.example",
      "-f",
      "docker-compose.prod.yml",
      "-f",
      "-",
      "config",
      "--format",
      "json",
    ],
    {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      input: JSON.stringify(overlay),
      encoding: "utf8",
      windowsHide: true,
    },
  );
  assert.equal(result.status, 0);
  const { services } = JSON.parse(result.stdout);
  const shared = { migrate: "backend", "redis-cache": "redis" };
  assert.equal(Object.keys(services).length, components.length + 2);
  for (const [name, service] of Object.entries(services))
    assert.equal(service.image, images[shared[name] ?? name]);
});
