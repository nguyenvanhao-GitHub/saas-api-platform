// Builds and pushes the three application images and writes the manifest that release.mjs
// accepts. CI runs it on main after `docker login`; see docs/deploy-vps.md.
// Usage: APP_DOMAIN=... SITE_DOMAIN=... node deploy/publish.mjs <registry folder> <SHA> <file>
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { components, releaseOverlay } from "./release.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const built = ["backend", "frontend", "portal"];
const others = components.filter((name) => !built.includes(name));

/** `registry/name@sha256:…` of an image that was just pushed or pulled. */
export function pinned(reference, repoDigests) {
  const name = reference.replace(/:[^:/]+$/, "");
  const digest = repoDigests.find((item) => item.startsWith(name + "@"));
  if (!digest) throw Error("No registry digest for " + reference);
  // Docker shortens the names of its own registry.
  if (/^[^/]+[.:][^/]*\//.test(name)) return digest;
  return "docker.io/" + (name.includes("/") ? "" : "library/") + digest;
}

function hostNames({ APP_DOMAIN: app, SITE_DOMAIN: site }) {
  for (const [name, value] of Object.entries({ APP_DOMAIN: app, SITE_DOMAIN: site }))
    if (
      !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(value ?? "") ||
      /(^|\.)example\.(com|org|net)$/.test(value)
    )
      throw Error(name + " must be the real host name: the images contain it");
  return { app, site };
}

/** `docker(args, { input, read })` runs one command; with `read` it returns the output. */
export function publish({ registry, sha, env }, docker) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw Error("Expected a full lowercase commit SHA");
  const { app, site } = hostNames(env);
  // Registries accept lowercase names only.
  const own = Object.fromEntries(
    built.map((name) => [name, `${registry.toLowerCase()}/${name}:${sha}`]),
  );
  const overlay = {
    services: Object.fromEntries(built.map((name) => [name, { image: own[name] }])),
  };
  // The production file says how to build, so the build arguments are never forgotten.
  const compose = (args, options) =>
    docker(
      [
        "compose",
        "--env-file",
        "deploy/.env.prod.example",
        "-f",
        "docker-compose.prod.yml",
        "-f",
        "-",
        ...args,
      ],
      { ...options, input: JSON.stringify(overlay) },
    );

  compose(["build", ...built]);
  for (const [image, folder, address] of [
    [own.frontend, "/usr/share/nginx/html", site],
    [own.portal, "/app/.next", app],
  ])
    docker(["run", "--rm", "--entrypoint", "grep", image, "-rqF", `https://${address}`, folder]);
  compose(["push", ...built]);
  compose(["pull", ...others]);

  const { services } = JSON.parse(compose(["config", "--format", "json"], { read: true }));
  const images = {};
  for (const name of components) {
    const { image } = services[name];
    const digests = docker(["image", "inspect", "--format", "{{json .RepoDigests}}", image], {
      read: true,
    });
    images[name] = pinned(image, JSON.parse(digests));
  }
  const manifest = { sha, images };
  releaseOverlay(manifest, sha);
  return manifest;
}

function run(args, { input, read } = {}) {
  const result = spawnSync("docker", args, {
    cwd: root,
    input,
    encoding: "utf8",
    stdio: [input ? "pipe" : "ignore", read ? "pipe" : "inherit", "inherit"],
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.status !== 0)
    throw Error("Failed: docker " + args.filter((arg) => arg !== "-").join(" "));
  return result.stdout;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [registry, sha, file, ...rest] = process.argv.slice(2);
  if (!file || rest.length) throw Error("Expected a registry folder, a commit SHA and a file");
  const manifest = publish({ registry, sha, env: process.env }, run);
  writeFileSync(file, JSON.stringify(manifest, null, 2) + "\n");
  console.log(manifest);
}
