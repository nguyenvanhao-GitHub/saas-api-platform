import { expect, test } from '@playwright/test';
import { unique } from './env';

test('signed-out visitors sign in first, then see the page they asked for', async ({ page }) => {
  const email = `${unique('back')}@example.com`;
  const password = 'Secret123';
  const created = await page.request.post('/api/v1/auth/register', {
    data: { email, password, fullName: 'Back' },
  });
  expect(created.ok()).toBe(true);
  await page.context().clearCookies();

  await page.goto('/api-keys');
  await expect(page).toHaveURL(/\/login\?returnUrl=/);
  await page.locator('[formcontrolname="email"]').fill(email);
  await page.locator('[formcontrolname="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/api-keys$/);
});

test('the public status page works without signing in', async ({ page }) => {
  await page.goto('/status');
  await expect(page.locator('body')).not.toContainText('status_page.');
  await expect(page.getByRole('heading').first()).toBeVisible();
});

test('a wrong password is refused with a message, not an error page', async ({ page }) => {
  await page.goto('/login');
  await page.locator('[formcontrolname="email"]').fill('nobody@example.com');
  await page.locator('[formcontrolname="password"]').fill('Wrong@Passw0rd');
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText(/không chính xác/i)).toBeVisible();
});

test('a slow start shows a sign of loading, not an empty screen', async ({ page }) => {
  await page.route('**/api/v1/auth/refresh-token', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    await route.continue();
  });
  await page.goto('/login');
  const loading = page.getByRole('status', { name: 'SaaS API Hub' });
  await expect(loading).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(loading).toHaveCount(0);
});
