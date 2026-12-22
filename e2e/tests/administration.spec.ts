import { expect, test } from '@playwright/test';
import { unique } from './env';

const API = '/api/v1';
const ADMIN = { email: 'admin@saas-platform.com', password: 'Admin@123456' };

test('an administrator locks a customer out, and lets them back in', async ({
  page,
  playwright,
  baseURL,
}) => {
  const customer = { email: `${unique('lock')}@example.com`, password: 'Secret123' };
  // A context of its own, so the customer and the administrator keep separate cookies.
  const outside = await playwright.request.newContext({ baseURL });
  const created = await outside.post(`${API}/auth/register`, {
    data: { ...customer, fullName: 'Lock Me' },
  });
  expect(created.status()).toBe(201);
  const signIn = async () => (await outside.post(`${API}/auth/login`, { data: customer })).status();

  const admin = await page.request.post(`${API}/auth/login`, { data: ADMIN });
  test.skip(!admin.ok(), 'needs the demo administrator (npm run prisma:seed)');

  await page.goto('/admin/users');
  await page.getByRole('searchbox').fill(customer.email);
  await page.getByRole('searchbox').press('Enter');
  const row = page.getByRole('row').filter({ hasText: customer.email });
  await expect(page.locator('tbody tr')).toHaveCount(1);

  page.on('dialog', (dialog) => dialog.accept());
  await row.getByRole('button', { name: 'Khóa', exact: true }).click();
  await expect(row).toContainText('Đã khóa');
  expect(await signIn()).toBe(401);
  expect((await outside.post(`${API}/auth/refresh-token`)).status()).toBe(401);

  await row.getByRole('button', { name: 'Mở khóa' }).click();
  await expect(row).toContainText('Đang hoạt động');
  expect(await signIn()).toBe(200);
  await outside.dispose();
});

test('an administrator sees what customers subscribed to and were billed', async ({ page }) => {
  const admin = await page.request.post(`${API}/auth/login`, { data: ADMIN });
  test.skip(!admin.ok(), 'needs the demo administrator (npm run prisma:seed)');

  await page.goto('/admin/billing');
  await expect(page.getByRole('columnheader', { name: 'Khách hàng' })).toBeVisible();
  await page.getByRole('tab', { name: 'Hóa đơn' }).click();
  await expect(page.getByRole('columnheader', { name: 'Tháng tính cước' })).toBeVisible();
  const answer = page.waitForResponse((res) => res.url().includes('status=PAID'));
  await page.getByTestId('status-filter').selectOption('PAID');
  expect((await answer).status()).toBe(200);
  await expect(page.locator('tbody')).not.toContainText('Chưa thanh toán');
});
