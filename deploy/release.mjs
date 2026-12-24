// Only accept pre-approved manifests. This tool never builds or publishes images.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, join } from "node:path";
import {
  environmentProblems,
  hasTelemetry,
  mailDisabled,
  readEnvironment,
} from "./environment.mjs";
const root = fileURLToPath(new URL("..", import.meta.url));
/** Every image of a manifest. The other two services use one of these. */
export const components = [
  "backend",
  "frontend",
  "portal",
  "postgres",
  "mongo",
  "redis",
  "caddy",
];
export function releaseOverlay(manifest, sha, telemetry = true) {
  if (!/^[a-f0-9]{40}$/.test(sha) || manifest?.sha !== sha)
    throw Error("Release SHA mismatch");
  const services = {};
  for (const component of components) {
    const image = manifest.images?.[component];
    // A server without MongoDB needs no approval of its image.
    if (component === "mongo" && !telemetry && image === undefined) continue;
    if (
      typeof image !== "string" ||
      !/^[a-z0-9]+(?:[._-][a-z0-9]+)*(?::[0-9]{1,5})?(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)*@sha256:[a-f0-9]{64}$/.test(
        image,
      )
    )
      throw Error("Missing or mutable image for " + component);
    services[component] = { image };
  }
  services.migrate = { image: services.backend.image };
  services["redis-cache"] = { image: services.redis.image };
  return { services };
}

export function commands(mode) {
  if (mode === "--check") return [["config", "--quiet"]];
  if (mode === "--apply")
    return [
      ["config", "--quiet"],
      ["pull", "--policy", "missing"],
      ["up", "-d", "--no-build", "--wait", "--wait-timeout", "240"],
      // A new Caddyfile does not restart the container.
      [
        "exec",
        "-T",
        "caddy",
        "caddy",
        "reload",
        "--config",
        "/etc/caddy/Caddyfile",
      ],
    ];
  // Previous application binaries must have already passed compatibility checks
  // against the current database. Never touch database containers or run a down migration.
  if (mode === "--rollback-app")
    return [
      ["config", "--quiet"],
      ["pull", "--policy", "missing", "backend", "frontend", "portal"],
      [
        "up",
        "-d",
        "--no-build",
        "--no-deps",
        "--wait",
        "--wait-timeout",
        "180",
        "backend",
        "frontend",
        "portal",
      ],
    ];
  throw Error("Unknown release operation");
}

function run() {
  const [mode, sha, ...rest] = process.argv.slice(2);
  const steps = commands(mode);
  if (rest.length || !/^[a-f0-9]{40}$/.test(sha))
    throw Error("Expected a full lowercase commit SHA");
  const env = readEnvironment(join(root, "deploy", ".env.prod"));
  if (mode !== "--rollback-app") {
    const problems = environmentProblems(env);
    if (problems.length)
      throw Error("Correct deploy/.env.prod first.\n  " + problems.join("\n  "));
    if (mailDisabled(env))
      console.warn(
        "Email is disabled: nobody can confirm an address, so new accounts cannot change anything and there can be no administrator. Set MAIL_PROVIDER in deploy/.env.prod.",
      );
  }
  const metadata = JSON.parse(
    readFileSync(join(root, "deploy", "approved", sha + ".json"), "utf8"),
  );
  const overlay = releaseOverlay(metadata, sha, hasTelemetry(env));
  if (
    mode === "--rollback-app" &&
    metadata.rollbackCompatibleWith !== process.env.CURRENT_RELEASE_SHA
  )
    throw Error("Missing rollback compatibility approval");
  if (
    mode === "--rollback-app" &&
    !/^[a-f0-9]{40}$/.test(process.env.CURRENT_RELEASE_SHA)
  )
    throw Error("Expected CURRENT_RELEASE_SHA");
  function compose(args) {
    const result = spawnSync(
      "docker",
      [
        "compose",
        "--env-file",
        "deploy/.env.prod",
        "-f",
        "docker-compose.prod.yml",
        "-f",
        "-",
        ...args,
      ],
      {
        cwd: root,
        input: JSON.stringify(overlay),
        stdio: ["pipe", "inherit", "inherit"],
        windowsHide: true,
        timeout: 900000,
      },
    );
    if (result.status !== 0)
      throw Error(
        "Release step failed: " +
          args[0] +
          ". Check health and migration state before any rollback.",
      );
  }
  for (const step of steps) compose(step);
  if (mode !== "--check") {
    compose([
      "exec",
      "-T",
      "backend",
      "wget",
      "-qO",
      "/dev/null",
      "http://127.0.0.1:3000/api/v1/health",
    ]);
    compose([
      "exec",
      "-T",
      "frontend",
      "wget",
      "-qO",
      "/dev/null",
      "http://127.0.0.1/login",
    ]);
    compose([
      "exec",
      "-T",
      "portal",
      "wget",
      "-qO",
      "/dev/null",
      "http://127.0.0.1:3001/",
    ]);
  }
  console.log("Release operation complete", mode, sha);
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    run();
  } catch (error) {
    console.error(
      "Release halted:",
      error instanceof SyntaxError
        ? "Malformed release manifest"
        : error.message,
    );
    process.exitCode = 1;
  }
}
