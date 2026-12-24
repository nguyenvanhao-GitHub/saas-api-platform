import { expect, Page, test } from '@playwright/test';
import { unique } from './env';

/** The console on a phone: the menu is a drawer and nothing overflows sideways. */
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function noSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test('on a phone the menu is a drawer and pages fit the screen', async ({ page }) => {
  await page.goto('/register');
  await page.locator('[formcontrolname="fullName"]').fill('Mobile Tester');
  await page.locator('[formcontrolname="email"]').fill(`${unique('mobile')}@example.com`);
  await page.locator('[formcontrolname="password"]').fill('E2e@Passw0rd');
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const sidebar = page.getByTestId('sidebar');
  await expect(sidebar).not.toBeInViewport();
  await noSidewaysScroll(page);

  // The menu button opens the drawer; following a link closes it.
  await page.getByTestId('menu-button').click();
  await expect(sidebar).toBeInViewport();
  await sidebar.locator('a[href="/invoices"]').click();
  await expect(page).toHaveURL(/\/invoices$/);
  await expect(sidebar).not.toBeInViewport();
  await noSidewaysScroll(page);

  // The backdrop closes it too.
  await page.getByTestId('menu-button').click();
  await expect(sidebar).toBeInViewport();
  await page.getByTestId('drawer-backdrop').click({ position: { x: 370, y: 400 } });
  await expect(sidebar).not.toBeInViewport();

  // A table is a list of cards here, so the buttons of a row are not beside the screen.
  await page.goto('/api-keys');
  await page.getByRole('button', { name: '+ Tạo key' }).click();
  await page.locator('[formcontrolname="keyName"]').fill('phone key');
  await page.locator('form').getByRole('button', { name: 'Tạo key' }).click();
  await page.getByRole('button', { name: 'Tôi đã lưu key' }).click();
  await noSidewaysScroll(page);
  const revoke = page.getByRole('button', { name: 'Thu hồi' });
  await revoke.scrollIntoViewIfNeeded();
  await expect(revoke).toBeInViewport({ ratio: 1 });
});
