import { expect, Page, test } from '@playwright/test';
import { env, unique } from './env';

/**
 * The flow a new customer goes through, end to end and without seed data:
 * sign up, put an API behind the gateway, create a key, call the gateway
 * with it, then find that exact request in the traces.
 */
test.describe.configure({ mode: 'serial' });

let page: Page;
const email = `${unique('e2e')}@example.com`;
const password = 'E2e@Passw0rd';
const apiSlug = unique('fx');
let orgSlug = '';
let apiKey = '';
let requestId = '';

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
});

test.afterAll(async () => {
  await page.close();
});

test('a visitor signs up and lands on the dashboard', async () => {
  await page.goto('/register');
  await page.locator('[formcontrolname="fullName"]').fill('E2E Tester');
  await page.locator('[formcontrolname="email"]').fill(email);
  await page.locator('[formcontrolname="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('the owner puts an upstream API behind the gateway', async () => {
  await page.goto('/apis');
  orgSlug = (await page.locator('h1 + p .font-mono').first().innerText()).trim();
  expect(orgSlug).not.toBe('');

  await page.getByRole('button', { name: '+ Thêm API' }).click();
  const form = page.locator('form');
  await form.locator('[formcontrolname="name"]').fill('FX rates');
  await form.locator('[formcontrolname="slug"]').fill(apiSlug);
  await form.locator('[formcontrolname="baseUrl"]').fill(`${env.upstreamUrl}/fx`);
  await form.locator('[formcontrolname="cacheTtlSeconds"]').fill('0');
  await form.getByRole('button', { name: 'Lưu' }).click();

  await expect(page.getByText(`/gw/${orgSlug}/${apiSlug}`).first()).toBeVisible();
});

test('the owner creates an API key that is shown exactly once', async () => {
  await page.goto('/api-keys');
  await page.getByRole('button', { name: '+ Tạo key' }).click();
  await page.locator('[formcontrolname="keyName"]').fill('e2e key');
  await page.locator('form').getByRole('button', { name: 'Tạo key' }).click();

  const shown = page.locator('code', { hasText: 'sk_live_' });
  await expect(shown).toBeVisible();
  apiKey = (await shown.innerText()).trim();
  expect(apiKey).toMatch(/^sk_live_[A-Za-z0-9_-]{32}$/);

  await page.getByRole('button', { name: 'Tôi đã lưu key' }).click();
  // Only the masked form is listed afterwards.
  await expect(page.getByText(apiKey)).toHaveCount(0);
  await expect(page.getByText(/sk_live_.{4}•+/).first()).toBeVisible();
});

test('the gateway proxies a call made with the key, and rejects one without it', async ({
  request,
}) => {
  const url = `${env.gatewayUrl}/gw/${orgSlug}/${apiSlug}/rates`;

  const ok = await request.get(url, { headers: { 'X-API-KEY': apiKey } });
  expect(ok.status()).toBe(200);
  expect(await ok.json()).toMatchObject({ base: 'VND' });
  expect(ok.headers()['x-ratelimit-limit']).toBeDefined();
  requestId = ok.headers()['x-request-id'];
  expect(requestId).toBeTruthy();

  const missing = await request.get(url);
  expect(missing.status()).toBe(401);
  expect(await missing.json()).toMatchObject({ code: 'API_KEY_MISSING' });
});

test('that exact request shows up in the traces with its waterfall', async () => {
  // Traces are written after the response; give the recorder a moment.
  await expect(async () => {
    await page.goto('/tracing');
    await page.getByRole('searchbox').fill(requestId);
    await page.getByRole('button', { name: 'Tìm', exact: true }).click();
    await expect(page.getByTitle(requestId)).toHaveCount(1, { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });

  await page.getByTitle(requestId).click();
  await expect(page.getByText(`TRACE: ${requestId}`)).toBeVisible();
  await expect(page.getByText('Upstream').first()).toBeVisible();
});
