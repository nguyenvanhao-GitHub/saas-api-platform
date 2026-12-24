// Sends real requests through deploy/caddy/Caddyfile. CI starts Caddy in front of the
// development stack as app.localhost and site.localhost: for such names Caddy signs the
// certificates itself, so nothing leaves the machine.
// Usage: node deploy/check-proxy.mjs <port of Caddy on 127.0.0.1>
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { request } from "node:https";
import { setTimeout as pause } from "node:timers/promises";

const port = Number(process.argv[2]);
const app = "app.localhost";
const site = "site.localhost";
const policy = "frame-ancestors 'none'; base-uri 'self'; object-src 'none'";

function call(host, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const outgoing = request({
      host: "127.0.0.1",
      port,
      path,
      servername: host,
      headers: { host, ...headers },
      // No authority knows this certificate, and the address is always this machine.
      rejectUnauthorized: false,
      timeout: 10_000,
    });
    outgoing.on("timeout", () => outgoing.destroy(Error("No answer")));
    outgoing.on("error", reject);
    outgoing.on("upgrade", ({ statusCode, headers }, socket) => {
      socket.destroy();
      resolve({ status: statusCode, headers });
    });
    outgoing.on("response", async (response) => {
      let body = "";
      for await (const chunk of response) body += chunk;
      resolve({ status: response.statusCode, headers: response.headers, body });
    });
    outgoing.end();
  });
}

/** Node joins repeated headers with a comma, so a doubled one fails here too. */
function hasHeaders(answer, expected) {
  for (const [name, value] of Object.entries(expected))
    assert.equal(answer.headers[name], value, name);
}

let page;
for (let attempt = 1; !page; attempt++) {
  try {
    page = await call(app, "/login");
  } catch (error) {
    if (attempt === 30) throw error;
    await pause(1000);
  }
}
assert.equal(page.status, 200);
hasHeaders(page, {
  "cache-control": "no-cache",
  "content-security-policy": policy,
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  server: undefined,
});

const [script] = page.body.match(/main-[A-Z0-9]{8}\.js/) ?? [];
assert.ok(script, "The page names its main script");
hasHeaders(await call(app, "/" + script), {
  "cache-control": "public, max-age=31536000, immutable",
  "content-security-policy": policy,
});
const gone = await call(app, "/chunk-00000000.js");
assert.equal(gone.status, 404);
assert.equal(gone.headers["cache-control"], undefined);

assert.equal((await call(app, "/api/v1/live")).status, 200);
const unknown = await call(app, "/gw/nobody/nothing");
assert.match(unknown.headers["content-type"], /application\/problem\+json/);

const socket = await call(app, "/socket.io/?EIO=4&transport=websocket", {
  connection: "Upgrade",
  upgrade: "websocket",
  "sec-websocket-version": "13",
  "sec-websocket-key": randomBytes(16).toString("base64"),
});
assert.equal(socket.status, 101);

const portal = await call(site, "/en");
assert.equal(portal.status, 200);
hasHeaders(portal, {
  "content-security-policy": policy + "; form-action 'self'",
  "x-frame-options": "DENY",
  "strict-transport-security": "max-age=31536000",
  server: undefined,
});
console.log("Pages, files, API, WebSocket and headers are right behind Caddy.");
