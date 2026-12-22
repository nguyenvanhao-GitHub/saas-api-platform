import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { releaseOverlay, commands } from "./release.mjs";
const sha = "1".repeat(40);
const images = Object.fromEntries(
  ["backend", "frontend", "portal", "postgres", "mongo", "redis", "caddy"].map(
    (name) => [
      name,
      "registry.example.test/saas/" + name + "@sha256:" + "d".repeat(64),
    ],
  ),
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
test("application rollback cannot start databases or execute migrations", () => {
  const steps = commands("--rollback-app");
  assert.ok(steps.at(-1).includes("--no-deps"));
  for (const step of steps) {
    assert.ok(
      !step.some((arg) =>
        ["migrate", "postgres", "redis", "mongo", "down", "--build"].includes(
          arg,
        ),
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
  for (const [name, service] of Object.entries(services))
    assert.equal(service.image, images[name === "migrate" ? "backend" : name]);
});
