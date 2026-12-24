// Fails when a production dependency has a high or critical advisory nobody has looked at.
// Usage: node deploy/check-dependencies.mjs <folder with package-lock.json> [...]
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/** Reviewed advisories. Each needs a reason and a date after which it must be reviewed again. */
export const ACCEPTED = {
  "GHSA-qmhq-mh7j-xr7c": {
    reason: "mongodb: only mongodb+srv:// addresses, and this project uses mongodb://. Needs Mongoose 9.",
    until: "2027-03-31",
  },
  "GHSA-ggr8-5vv4-36mx": {
    reason: "deepmerge-ts: only the Prisma command line, reading this repository's own files. Needs Prisma 7.",
    until: "2027-03-31",
  },
  "GHSA-38f7-945m-qr2g": {
    reason: "effect: only the Prisma command line, which serves no requests. Needs Prisma 7.",
    until: "2027-03-31",
  },
  "GHSA-7589-6fvf-x4pw": {
    reason: "effect: only the Prisma command line, reading this repository's own files. Needs Prisma 7.",
    until: "2027-03-31",
  },
  "GHSA-mrhx-c7xc-m3w5": {
    reason: "zod: only validates the environment variables at start-up. Needs Zod 4.",
    until: "2027-03-31",
  },
};

/** Lines describing the advisories in an `npm audit --json` report that must stop the build. */
export function unreviewed(report, accepted = ACCEPTED, today = new Date()) {
  if (!report.vulnerabilities) throw new Error("npm audit gave no report: " + (report.message ?? ""));
  const problems = new Set();
  for (const { name, via } of Object.values(report.vulnerabilities)) {
    // A string is another package in this same report, which is listed on its own.
    for (const advisory of via) {
      if (typeof advisory === "string" || !["high", "critical"].includes(advisory.severity)) continue;
      const id = advisory.url.split("/").pop();
      const known = Object.hasOwn(accepted, id) ? accepted[id] : undefined;
      if (known && today < new Date(known.until + "T23:59:59Z")) continue;
      const note = known ? ` (review ran out on ${known.until})` : "";
      problems.add(`${advisory.severity} ${name} ${id}: ${advisory.title}${note}`);
    }
  }
  return [...problems];
}

function audit(cwd) {
  // npm exits with 1 when it finds anything, so only its output says what happened.
  const run = spawnSync("npm audit --omit=dev --json", { cwd, shell: true, encoding: "utf8" });
  return JSON.parse(run.stdout);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  for (const folder of process.argv.slice(2)) {
    const problems = unreviewed(audit(folder));
    console.log(`${folder}: ${problems.length ? "NOT OK" : "ok"}`);
    for (const line of problems) console.log("  " + line);
    if (problems.length) process.exitCode = 1;
  }
}
