// Lightweight, read-only smoke probe for the public reverse proxy.
// Usage: node deploy/check-stack.mjs [console address] [address of the public site]
const [origin, site] = [process.argv[2] ?? "http://127.0.0.1", process.argv[3]].map(
  (address) => address && new URL(address),
);
for (const { hostname, protocol } of [origin, site].filter(Boolean))
  if (!["127.0.0.1", "localhost", "[::1]"].includes(hostname) && protocol !== "https:")
    throw Error("HTTPS required outside loopback");
const checks = [
  [origin, "/api/v1/live", "UP"],
  [origin, "/api/v1/health", "UP"],
  [origin, "/api/v1/public/status", "ALL_SYSTEMS_OPERATIONAL"],
  [origin, "/login", "html"],
];
if (site) checks.push([site, "/en", "html"], [site, "/en/pricing", "html"]);
for (const [base, route, expected] of checks) {
  const start = Date.now();
  try {
    const res = await fetch(new URL(route, base), {
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    const data = expected === "html" ? null : (await res.json()).data;
    const state =
      expected === "html"
        ? res.headers.get("content-type")?.includes("text/html")
          ? "html"
          : "unknown"
        : (data.status ?? data.overallStatus);
    console.log(
      JSON.stringify({
        route,
        status: res.status,
        state,
        ms: Date.now() - start,
      }),
    );
    if (!res.ok || state !== expected) process.exitCode = 1;
  } catch {
    console.error(JSON.stringify({ route, error: "unavailable" }));
    process.exitCode = 1;
  }
}
