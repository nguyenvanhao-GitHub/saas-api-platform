import { expect, Page, test } from '@playwright/test';
import { env, unique } from './env';

const API = '/api/v1';
const ADMIN = { email: 'admin@saas-platform.com', password: 'Admin@123456' };

/** Signs up through the API. The refresh cookie it sets also signs the page in. */
async function signUp(page: Page): Promise<{ Authorization: string }> {
  const res = await page.request.post(`${API}/auth/register`, {
    data: { email: `${unique('rel')}@example.com`, password: 'E2e@Passw0rd', fullName: 'Reliable' },
  });
  expect(res.status()).toBe(201);
  return { Authorization: `Bearer ${(await res.json()).data.accessToken}` };
}

test('a list the server cannot deliver is not called empty, and can be tried again', async ({
  page,
}) => {
  await signUp(page);
  await page.route('**/webhooks/me', (route) => route.fulfill({ status: 500, json: {} }));
  await page.goto('/webhooks');
  await expect(page.getByTestId('load-failed')).toContainText('Không tải được dữ liệu');
  await expect(page.getByText('Chưa có webhook endpoint nào.')).toHaveCount(0);

  await page.unroute('**/webhooks/me');
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByText('Chưa có webhook endpoint nào.')).toBeVisible();
});

test('a double click opens one ticket', async ({ page }) => {
  const headers = await signUp(page);
  await page.route('**/support-tickets', async (route) => {
    if (route.request().method() === 'POST') await new Promise((done) => setTimeout(done, 600));
    await route.continue();
  });
  await page.goto('/support-tickets');
  await page.locator('[name="title"]').fill('Slow since noon');
  await page.locator('[name="description"]').fill('Every call takes 5 seconds');
  const box = (await page.getByRole('button', { name: 'Gửi ticket' }).boundingBox())!;
  const middle = [box.x + box.width / 2, box.y + box.height / 2] as const;
  await page.mouse.click(...middle);
  await page.waitForTimeout(120);
  await page.mouse.click(...middle);
  await expect(page.getByText('Slow since noon')).toBeVisible();
  const list = await page.request.get(`${API}/support-tickets`, { headers });
  expect((await list.json()).data.totalElements).toBe(1);
});

test('a dialog closes with Escape, and a firewall rule starts empty', async ({ page }) => {
  await signUp(page);
  await page.goto('/firewall');
  const add = page.getByRole('button', { name: 'Thêm quy tắc' });
  await add.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Địa chỉ IP / dải CIDR')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(add).toBeFocused();
});

test('the playground offers the APIs that are on', async ({ page }) => {
  const headers = await signUp(page);
  const add = async (slug: string) => {
    const data = { slug, name: slug, baseUrl: `${env.upstreamUrl}/fx` };
    const res = await page.request.post(`${API}/upstream-apis`, { headers, data });
    expect(res.status()).toBe(201);
    return (await res.json()).data.id;
  };
  await add('live');
  // The newest API comes first in the list.
  const paused = await add('paused');
  const res = await page.request.patch(`${API}/upstream-apis/${paused}`, {
    headers,
    data: { isActive: false },
  });
  expect(res.ok()).toBe(true);
  await page.goto('/playground');
  const menu = page.locator('app-playground-page select').first();
  await expect(menu).toHaveValue('live');
  await expect(menu.locator('option')).toHaveCount(1);
});

test('a reply from support appears without a reload, and the bell counts it', async ({
  page,
  playwright,
  baseURL,
}) => {
  const staff = await playwright.request.newContext({ baseURL });
  const admin = await staff.post(`${API}/auth/login`, { data: ADMIN });
  test.skip(!admin.ok(), 'needs the demo administrator (npm run prisma:seed)');
  const staffHeaders = { Authorization: `Bearer ${(await admin.json()).data.accessToken}` };

  const headers = await signUp(page);
  const ticket = await page.request.post(`${API}/support-tickets`, {
    headers,
    data: { title: 'Invoice', description: 'Wrong month', category: 'BILLING', priority: 'LOW' },
  });
  const { id } = (await ticket.json()).data;

  // Listening starts before the page opens: the first frames arrive at once.
  const live = new Promise<void>((resolve) =>
    page.on('websocket', (socket) =>
      socket.on('framereceived', ({ payload }) => {
        if (`${payload}`.includes('auth:ready')) resolve();
      }),
    ),
  );
  await page.goto('/support-tickets');
  await expect(page.getByText('Wrong month')).toBeVisible();
  await live;

  const reply = await staff.post(`${API}/support-tickets/${id}/comments`, {
    headers: staffHeaders,
    data: { body: 'Corrected, please look again' },
  });
  expect(reply.status()).toBe(201);
  await expect(page.getByText('Corrected, please look again')).toBeVisible();
  await expect(page.locator('app-notification-bell button').first()).toContainText('1');
  await staff.dispose();
});
