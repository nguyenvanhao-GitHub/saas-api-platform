import { expect, test } from '@playwright/test';

test('the recovery screen replaces the login form and validates the new password', async ({
  page,
}) => {
  await page.goto('/login');
  await page.locator('#access-email').fill('demo@example.test');
  await page.locator('#access-password').fill('Testing123');
  await page.locator('[aria-pressed="false"]').click();
  await expect(page.locator('#access-password')).toHaveAttribute('type', 'text');
  await page.locator('a[href="/forgot-password"]').click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(page.locator('#access-email')).toHaveValue('demo@example.test');
  await expect(page.locator('#access-password')).toHaveCount(0);
  await page.route('**/auth/forgot-password', (route) => route.fulfill({ status: 204 }));
  await page.locator('button[type="submit"]').click();
  await expect(page.locator('#access-token')).toBeVisible();
  await page.locator('#access-token').fill('a'.repeat(64));
  await page.locator('#access-password').fill('NewTesting123');
  await page.locator('#access-confirm').fill('NewTesting456');
  await page.locator('button[type="submit"]').click();
  await expect(page.getByRole('alert')).toContainText('không khớp');
  await page.route('**/auth/reset-password', (route) => route.fulfill({ status: 204 }));
  await page.locator('#access-confirm').fill('NewTesting123');
  await page.locator('button[type="submit"]').click();
  await expect(page.getByRole('heading', { name: 'Đã đổi mật khẩu' })).toBeVisible();
  await expect(page.locator('input')).toHaveCount(0);
});
test('a direct recovery link removes its secret from the address bar', async ({ page }) => {
  await page.goto('/forgot-password#' + 'b'.repeat(64));
  await expect(page.locator('#access-confirm')).toBeVisible();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(page.locator('#access-token')).toHaveCount(0);
});
test('auth screens fit a narrow phone and keep the submit action accessible', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 });
  for (const path of ['/login', '/register', '/forgot-password']) {
    await page.goto(path);
    const shell = page.locator('.access-shell');
    await expect(page.getByRole('heading').last()).toBeVisible();
    expect(await shell.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const submit = page.locator('button[type="submit"]');
    await submit.scrollIntoViewIfNeeded();
    await expect(submit).toBeInViewport();
    await expect(page.getByTestId('language-picker')).toHaveValue('vi');
  }
});

test('administrator login requests an authenticator code only after the password check', async ({
  page,
}) => {
  await page.goto('/login');
  await expect(page.locator('#admin-otp')).toHaveCount(0);
  await page.route('**/auth/login', async (route) => {
    const otp = route.request().postDataJSON().otp;
    await route.fulfill({
      status: 401,
      contentType: 'application/problem+json',
      json: otp ? { code: 'MFA_INVALID', detail: 'Expired test code' } : { code: 'MFA_REQUIRED' },
    });
  });
  await page.locator('#access-email').fill('admin@example.test');
  await page.locator('#access-password').fill('Example123');
  await page.locator('button[type=submit]').click();
  await page.locator('#admin-otp').fill('123456');
  await page.locator('button[type=submit]').click();
  await expect(page.getByRole('alert')).toHaveText('Expired test code');
  await expect(page.locator('#admin-otp')).toHaveValue('');
});
