import { expect, Page, test } from '@playwright/test';

/** The public website, which has an address of its own beside the console. */
test.use({ baseURL: process.env.E2E_PORTAL_URL ?? 'http://localhost:3001' });

async function noSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, page.url()).toBeLessThanOrEqual(0);
}

test('the language comes from the browser until the visitor picks one', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto('/pricing?from=mail');
  await expect(page).toHaveURL(/\/ko\/pricing\?from=mail$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko-KR');

  // The menu works once the page's scripts run; it keeps the page and the query.
  await expect(async () => {
    await page.getByTestId('language-menu').selectOption('ja');
    await expect(page).toHaveURL(/\/ja\/pricing\?from=mail$/, { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja-JP');

  await page.goto('/docs/webhooks');
  await expect(page).toHaveURL(/\/ja\/docs\/webhooks$/);
  await context.close();
});

test('a plan leads to the sign-up page with the plan and the language', async ({ page }) => {
  const start = page.getByRole('link', { name: 'Start with this plan' }).first();
  // The image is built without the API, so the first visit may still show no plans.
  await expect(async () => {
    await page.goto('/en/pricing');
    await expect(start).toHaveAttribute('href', /\/register\?plan=[^&]+&lang=en$/, {
      timeout: 2_000,
    });
  }).toPass({ timeout: 30_000 });
});

test('the estimator reads 15.000 as fifteen thousand in Vietnamese', async ({ page }) => {
  await page.goto('/vi/pricing');
  await page.locator('#requestsUsed').fill('15.000');
  await page.getByRole('button', { name: 'Tính chi phí' }).click();
  await expect(page.getByText('$119,90', { exact: true })).toBeVisible();
  await expect(page.getByText('Bậc 3 (từ 10.001)')).toBeVisible();
});

test('the status page shows the state and the time of the check', async ({ page }) => {
  await page.goto('/en/status');
  await expect(page.locator('main time')).toBeVisible();
});

test('a missing page answers 404 in the language of the address', async ({ page }) => {
  const answer = await page.goto('/ko/nope');
  expect(answer?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('페이지를 찾을 수 없습니다');
  await expect(page).toHaveTitle('페이지를 찾을 수 없습니다 · SaaS API Platform');
});

for (const path of ['/pricing.html', '/api-docs']) {
  test(`${path} answers 404 in the language of the browser`, async ({ page }) => {
    const answer = await page.goto(path);
    expect(answer?.status()).toBe(404);
    await expect(page).toHaveURL(new RegExp(`/vi${path}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy trang');
  });
}

test('files at the root have no language', async ({ page }) => {
  for (const path of ['/robots.txt', '/sitemap.xml', '/icon.svg']) {
    const file = await page.request.get(path, { maxRedirects: 0 });
    expect(file.status(), path).toBe(200);
  }
});

test('pages cannot be framed, and a shared link has a name and a picture', async ({ page }) => {
  const answer = await page.goto('/en/docs/errors');
  const headers: Record<string, string> = answer?.headers() ?? {};
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');

  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute(
    'content',
    'SaaS API Platform',
  );
  const image = await page.locator('meta[property="og:image"]').first().getAttribute('content');
  // The address is absolute and may name the public domain; ask the server under test.
  const { pathname, search } = new URL(image ?? '');
  const picture = await page.request.get(pathname + search);
  expect(picture.status()).toBe(200);
  expect(picture.headers()['content-type']).toBe('image/png');
});

test('the footer leads to the legal drafts, which search engines must skip', async ({ page }) => {
  await page.goto('/en');
  await page.locator('footer').getByRole('link', { name: 'Terms' }).click();
  await expect(page).toHaveURL(/\/en\/terms$/);

  for (const path of ['/en/terms', '/en/privacy']) {
    await page.goto(path);
    await expect(page.getByRole('note')).toContainText('the Vietnamese version prevails');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('no page scrolls sideways', async ({ page }) => {
    for (const path of [
      '/vi',
      '/vi/pricing',
      '/vi/status',
      '/vi/docs/caching-and-pii',
      '/vi/docs/errors',
      '/vi/docs/webhooks',
      '/vi/privacy',
      '/en/docs/errors',
      '/en/privacy',
    ]) {
      await page.goto(path);
      await noSidewaysScroll(page);
    }
  });
});
