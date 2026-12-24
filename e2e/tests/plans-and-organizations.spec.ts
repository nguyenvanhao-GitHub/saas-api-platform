import { APIRequestContext, expect, Page, test } from '@playwright/test';
import { env, unique } from './env';

const API = '/api/v1';

/** Signs up through the API. The refresh cookie it sets also signs the page in. */
async function signUp(page: Page): Promise<{ token: string; orgSlug: string }> {
  const res = await page.request.post(`${API}/auth/register`, {
    data: {
      email: `${unique('plans')}@example.com`,
      password: 'E2e@Passw0rd',
      fullName: 'E2E Tester',
    },
  });
  expect(res.status()).toBe(201);
  const { data } = await res.json();
  return { token: data.accessToken, orgSlug: data.organization.slug };
}

async function create(request: APIRequestContext, token: string, path: string, data: object) {
  const res = await request.post(API + path, {
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
  expect(res.status()).toBe(201);
  return (await res.json()).data;
}

test('switching organization on the dashboard replaces its numbers', async ({ page, request }) => {
  const { token, orgSlug } = await signUp(page);
  const slug = unique('fx');
  await create(request, token, '/upstream-apis', {
    slug,
    name: 'FX',
    baseUrl: `${env.upstreamUrl}/fx`,
  });
  const { apiKey } = await create(request, token, '/api-keys', { keyName: 'e2e' });
  const call = await request.get(`${env.gatewayUrl}/gw/${orgSlug}/${slug}/rates`, {
    headers: { 'X-API-KEY': apiKey },
  });
  expect(call.status()).toBe(200);
  const second = unique('Second');
  await create(request, token, '/organizations', { name: second });

  const total = page.locator('.glass-card .text-2xl').first();
  // Traces are written after the response; give the recorder a moment.
  await expect(async () => {
    await page.goto('/dashboard');
    await expect(total).toHaveText('1', { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });

  const switcher = page.locator('app-org-switcher');
  await switcher.getByRole('button').first().click();
  await switcher.getByRole('button', { name: second }).click();
  await expect(switcher.getByRole('button').first()).toContainText(second);
  await expect(total).toHaveText('0');
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('the status page does not claim that everything works when the API is down', async ({
  page,
}) => {
  await page.route('**/public/status', (route) => route.abort());
  await page.goto('/status');
  const banner = page.getByRole('status');
  await expect(banner).toContainText('Không kết nối được tới API');
  await expect(banner).not.toContainText('hoạt động bình thường');
});

test('a plan is bought at the discounted price shown, and can be cancelled', async ({ page }) => {
  const plans = (await (await page.request.get(`${API}/products`)).json()).data;
  test.skip(
    !plans.some((plan: { code: string }) => plan.code === 'GROWTH'),
    'needs the demo plans and coupon (npm run prisma:seed)',
  );
  await signUp(page);
  await page.goto('/marketplace');
  const card = page
    .locator('.glass-panel')
    .filter({ has: page.getByRole('heading', { name: 'Growth', exact: true }) });
  const price = card.locator('.text-3xl');
  await expect(price).toHaveText('$49,00');
  await page.getByPlaceholder('Mã giảm giá...').fill('WELCOME50');
  await page.getByRole('button', { name: 'Áp dụng' }).click();
  await expect(price).toHaveText('$24,50');

  const question = page.getByTestId('confirm-message');
  await card.getByRole('button', { name: 'Đăng ký gói này' }).click();
  await expect(question).toContainText('$24,50');
  await page.getByTestId('confirm-yes').click();
  await expect(card.getByText('Đang áp dụng mã WELCOME50')).toBeVisible();

  // The price is part of the plan now, not of the code typed into the page.
  await page.reload();
  await expect(price).toHaveText('$24,50');

  await card.getByRole('button', { name: 'Hủy gói' }).click();
  await expect(question).toContainText('Hủy gói Growth?');
  await page.getByTestId('confirm-yes').click();
  await expect(card.getByRole('button', { name: 'Đăng ký gói này' })).toBeVisible();
});
