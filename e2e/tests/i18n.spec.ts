import { expect, test } from '@playwright/test';

/** The language menu changes the console texts and the language of API errors. */
test('switching to Japanese translates the console and the API errors', async ({ page }) => {
  await page.goto('/login');
  await page.getByTestId('language-picker').selectOption('ja');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.locator('button[type="submit"]')).toHaveText(/ログイン/);

  await page.locator('[formcontrolname="email"]').fill('nobody@example.com');
  await page.locator('[formcontrolname="password"]').fill('Wrong@Passw0rd');
  await page.locator('button[type="submit"]').click();
  // The message comes from the API, which answers in the Accept-Language the console sends.
  await expect(page.getByText('メールアドレスまたはパスワードが正しくありません')).toBeVisible();

  await page.reload();
  await expect(page.getByTestId('language-picker')).toHaveValue('ja');
  await expect(page.locator('button[type="submit"]')).toHaveText(/ログイン/);
});

test('a browser set to Korean opens the console in Korean', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto('/login');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  await expect(page.getByTestId('language-picker')).toHaveValue('ko');
  await context.close();
});
