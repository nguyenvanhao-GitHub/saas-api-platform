// Lightweight, read-only smoke probe for the public reverse proxy.
const origin = new URL(process.argv[2] ?? "http://127.0.0.1");
if (
  !["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname) &&
  origin.protocol !== "https:"
)
  throw Error("HTTPS required outside loopback");
for (const [route, expected] of [
  ["/api/v1/live", "UP"],
  ["/api/v1/health", "UP"],
  ["/api/v1/public/status", "ALL_SYSTEMS_OPERATIONAL"],
  ["/login", "html"],
]) {
  const start = Date.now();
  try {
    const res = await fetch(new URL(route, origin), {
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
