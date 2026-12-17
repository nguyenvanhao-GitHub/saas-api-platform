import { expect, test } from '@playwright/test';

test('signed-out visitors are sent to the login page', async ({ page }) => {
  await page.goto('/api-keys');
  await expect(page).toHaveURL(/\/login$/);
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
