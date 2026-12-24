// Loopback-only Playwright target for environments without Docker.
// Use only after building backend, sample upstream, production console and portal.
const path = require('node:path');
const { createRequire } = require('node:module');
const { randomBytes } = require('node:crypto');
const { spawn } = require('node:child_process');
const { setTimeout: pause } = require('node:timers/promises');
const req = createRequire(path.resolve(__dirname, '../saas-api-platform-backend/package.json'));
const db = new URL(process.env.E2E_DATABASE_URL);
if (
  db.hostname !== '127.0.0.1' ||
  db.pathname !== '/saas_api_platform_test' ||
  !/^\d+$/.test(process.env.E2E_REDIS_PORT)
)
  throw Error('A local test DB and separate Redis port are required');
const origin = 'http://127.0.0.1:15420';
const upstream = 'http://127.0.0.1:15421';
const site = 'http://127.0.0.1:15423';
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: db.href,
  REDIS_HOST: '127.0.0.1',
  REDIS_PORT: process.env.E2E_REDIS_PORT,
  JWT_SECRET: randomBytes(40).toString('hex'),
  PAYMENT_WEBHOOK_SECRET: randomBytes(32).toString('hex'),
  DATA_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
  PAYMENTS_SANDBOX: 'true',
  PAYMENTS_ENABLED: 'false',
  THROTTLE_ENABLED: 'false',
  OUTBOUND_ALLOW_PRIVATE_HOSTS: '127.0.0.1',
  CORS_ORIGIN: origin,
  TRUST_PROXY_HOPS: '0',
  E2E_BASE_URL: origin,
  E2E_GATEWAY_URL: origin,
  E2E_UPSTREAM_URL: upstream,
  E2E_PORTAL_URL: site,
});
delete process.env.MONGODB_URI;
const { NestFactory } = req('@nestjs/core');
const { AppModule } = req('./dist/app.module');
const { configureApp } = req('./dist/main');
const express = req('express');
const { createApp } = require('../services/sample-upstream/dist/app');

/** The built portal, once it answers. */
async function startPortal() {
  const folder = path.resolve(__dirname, '../saas-api-platform-portal');
  const portal = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '15423'],
    {
      cwd: folder,
      stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, NODE_ENV: 'production', API_BASE_URL: `${origin}/api/v1` },
    },
  );
  for (let attempt = 0; attempt < 60 && portal.exitCode === null; attempt++) {
    const answer = await fetch(`${site}/vi`).catch(() => null);
    if (answer?.ok) return portal;
    await pause(500);
  }
  portal.kill();
  throw Error('The portal did not start. Run npm run build in saas-api-platform-portal first');
}

async function run() {
  const app = await NestFactory.create(AppModule, { bodyParser: false, logger: ['error'] });
  const sample = createApp().listen(15421, '127.0.0.1');
  let portal;
  try {
    const folder = path.resolve(
      __dirname,
      '../saas-api-platform-frontend/dist/saas-api-platform-frontend/browser',
    );
    app.use(express.static(folder));
    app.use((request, response, next) => {
      if (request.method === 'GET' && !/^\/(api|gw|socket\.io)\//.test(request.path))
        return response.sendFile(path.join(folder, 'index.html'));
      next();
    });
    configureApp(app);
    await app.listen(15420, '127.0.0.1');
    if (process.argv.includes('--usage')) {
      await require('./pilot-usage.cjs')();
      return;
    }
    portal = await startPortal();
    const child = spawn(
      process.execPath,
      [require.resolve('@playwright/test/cli'), 'test', '--workers=1'],
      { cwd: __dirname, stdio: 'inherit' },
    );
    process.exitCode = await new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('exit', (code) => resolve(code ?? 1));
    });
  } finally {
    portal?.kill();
    sample.closeAllConnections();
    sample.close();
    await app.close();
  }
}
run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
