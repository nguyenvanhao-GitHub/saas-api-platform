import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ja from '@/i18n/dictionaries/ja.json';
import viTexts from '@/i18n/dictionaries/vi.json';
import type { QuoteFormState } from './quote-form';
import { QuoteEstimator } from './quote-estimator';

const quote = {
  planType: 'TIERED' as const,
  baseAmountUsd: 49,
  overageAmountUsd: 60,
  subtotalUsd: 109,
  discountUsd: 54.5,
  vatUsd: 5.45,
  totalUsd: 59.95,
  totalVnd: 1525728,
  appliedCouponCode: 'WELCOME50',
  tierBreakdown: [
    { tier: 'Tier 1 (0 - 1,000)', calls: 1000, unitPriceUsd: 0, amountUsd: 0 },
    { tier: 'Tier 2 (1,001 - 10,000)', calls: 9000, unitPriceUsd: 0.005, amountUsd: 45 },
  ],
};

const values = { planType: 'TIERED', basePriceUsd: '49', requestsUsed: '15000', couponCode: '' };

describe('QuoteEstimator', () => {
  it('sends the form to the action and shows the quote it returns', async () => {
    const action = vi.fn(
      async (_state: QuoteFormState, form: FormData): Promise<QuoteFormState> => ({
        status: 'success',
        values: { ...values, couponCode: String(form.get('couponCode')) },
        quote,
      }),
    );
    render(<QuoteEstimator action={action} lang="vi" t={viTexts.estimator} />);

    await userEvent.type(screen.getByLabelText('Mã giảm giá (không bắt buộc)'), 'welcome50');
    await userEvent.click(screen.getByRole('button', { name: 'Tính chi phí' }));

    expect(await screen.findByText('$59.95')).toBeTruthy();
    expect(screen.getByText('Giảm giá (WELCOME50)')).toBeTruthy();
    expect(screen.getByText('Tier 2 (1,001 - 10,000)')).toBeTruthy();

    const sent = action.mock.calls[0][1];
    expect(sent.get('planType')).toBe('TIERED');
    expect(sent.get('requestsUsed')).toBe('15000');
    expect(sent.get('couponCode')).toBe('welcome50');
  });

  it('says so when the coupon was not applied', async () => {
    const action = async (): Promise<QuoteFormState> => ({
      status: 'success',
      values: { ...values, couponCode: 'nope' },
      quote: { ...quote, discountUsd: 0, appliedCouponCode: null },
    });
    render(<QuoteEstimator action={action} lang="vi" t={viTexts.estimator} />);
    await userEvent.click(screen.getByRole('button', { name: 'Tính chi phí' }));

    expect(await screen.findByText(/Mã "NOPE" không dùng được/)).toBeTruthy();
  });

  it('shows field errors next to the inputs', async () => {
    const action = async (): Promise<QuoteFormState> => ({
      status: 'invalid',
      values: { ...values, requestsUsed: '-5' },
      fieldErrors: { requestsUsed: 'Số request không được âm' },
    });
    render(<QuoteEstimator action={action} lang="vi" t={viTexts.estimator} />);
    await userEvent.click(screen.getByRole('button', { name: 'Tính chi phí' }));

    const input = screen.getByLabelText('Số request dự kiến mỗi tháng');
    expect(await screen.findByText('Số request không được âm')).toBeTruthy();
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });

  it('shows the API error as an alert', async () => {
    const action = async (): Promise<QuoteFormState> => ({
      status: 'error',
      values,
      message: 'Không kết nối được tới API. Vui lòng thử lại sau ít phút.',
    });
    render(<QuoteEstimator action={action} lang="vi" t={viTexts.estimator} />);
    await userEvent.click(screen.getByRole('button', { name: 'Tính chi phí' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Không kết nối được');
  });

  it('speaks the page language and sends it with the form', async () => {
    const action = vi.fn(
      async (_state: QuoteFormState, form: FormData): Promise<QuoteFormState> => ({
        status: 'success',
        values: { ...values, couponCode: String(form.get('couponCode')) },
        quote,
      }),
    );
    render(<QuoteEstimator action={action} lang="ja" t={ja.estimator} />);

    await userEvent.type(screen.getByLabelText('クーポンコード（任意）'), 'welcome50');
    await userEvent.click(screen.getByRole('button', { name: '費用を計算' }));

    expect(await screen.findByText('割引 (WELCOME50)')).toBeTruthy();
    // Request counts use the reader's number format.
    expect(screen.getByText('9,000')).toBeTruthy();
    expect(action.mock.calls[0][1].get('lang')).toBe('ja');
  });
});
