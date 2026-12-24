import { RequestContext } from '../http/request-context';
import { SUPPORTED_LOCALES } from './locales';
import {
  isEmailed,
  localizeNotification,
  notificationContent,
  notificationPage,
} from './notifications';
import { CATALOGS, t } from './translate';
import { vi } from './messages/vi';

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

function inRequest<T>(locale: (typeof SUPPORTED_LOCALES)[number], run: () => T): T {
  return RequestContext.run(
    { correlationId: 'test-correlation', clientIp: '127.0.0.1', locale },
    run,
  );
}

describe('API messages', () => {
  it.each(SUPPORTED_LOCALES)(
    '%s has every key, with the same placeholders as Vietnamese',
    (locale) => {
      const catalog = CATALOGS[locale];
      expect(Object.keys(catalog).sort()).toEqual(Object.keys(vi).sort());
      for (const [key, text] of Object.entries(vi)) {
        expect({ key, placeholders: placeholders(catalog[key as keyof typeof vi]) }).toEqual({
          key,
          placeholders: placeholders(text),
        });
      }
    },
  );

  it('answers in the language of the current request and fills parameters', () => {
    const params = { title: 'x', invoiceNumber: 'INV-1', reason: 'y' };
    expect(t('notification.invoice_cancelled.content', params)).toContain('Hóa đơn INV-1');
    expect(inRequest('en', () => t('notification.invoice_cancelled.content', params))).toContain(
      'Invoice INV-1 was cancelled',
    );
    expect(inRequest('ja', () => t('proxy.rate_limited'))).toBe('レート制限を超えました');
    expect(t('proxy.rate_limited', undefined, 'zh')).toBe('超出调用频率限制');
  });

  it('leaves unknown placeholders visible instead of printing undefined', () => {
    expect(t('net.dns_failed', {})).toBe('Không phân giải được tên miền {host}');
  });
});

describe('numbers in messages', () => {
  it('are written the way the reader writes them', () => {
    const transfer = { amount: 1525728, reference: '0012.50' };
    expect(t('notification.payment_review.content', transfer)).toContain('1.525.728 VND');
    expect(t('notification.payment_review.content', transfer, 'en')).toContain('1,525,728 VND');
    // A reference is text, whatever it looks like.
    expect(t('notification.payment_review.content', transfer)).toContain('0012.50');
  });

  it('keep the cents of an amount in dollars', () => {
    const invoice = { invoiceNumber: 'INV-7', amount: '1250.50' };
    expect(t('notification.invoice_issued.content', invoice)).toContain('$1.250,50');
    expect(t('notification.invoice_issued.content', invoice, 'ja')).toContain('$1,250.50');
  });
});

describe('notifications', () => {
  it('stores the key and parameters, and shows each reader their own language', () => {
    const stored = inRequest('vi', () =>
      notificationContent('invoice_issued', { invoiceNumber: 'INV-7', amount: '96.80' }),
    );
    expect(stored).toMatchObject({
      messageKey: 'invoice_issued',
      params: { invoiceNumber: 'INV-7', amount: '96.80' },
      title: 'Hóa đơn mới đã được phát hành',
    });

    const inKorean = inRequest('ko', () => localizeNotification(stored));
    expect(inKorean.title).toBe('새 청구서가 발행되었습니다');
    expect(inKorean.content).toContain('INV-7');
    expect(inKorean.content).toContain('$96.80');
  });

  it('queues an email only for what people should not miss', () => {
    expect(notificationContent('ticket_reply', { code: 'T-1', title: 'x' }).emailNextAt).toEqual(
      expect.any(Date),
    );
    expect(notificationContent('alert_test', { threshold: 80 }).emailNextAt).toBeNull();
  });

  it('knows the page of every notification, and none for an old one without a key', () => {
    expect(notificationPage('alert_test')).toBe('/alerts');
    for (const key of [null, 'removed_long_ago', 'toString']) {
      expect(notificationPage(key)).toBeNull();
      expect(isEmailed(key)).toBe(false);
    }
  });

  it('renders in the language asked for when there is no request', () => {
    const stored = notificationContent('ticket_reply', { code: 'T-1', title: 'x' });
    expect(localizeNotification(stored, 'en').title).toBe('New reply on ticket T-1');
  });

  it('keeps the stored text of notifications created before keys existed', () => {
    const legacy = { messageKey: null, params: null, title: 'Cũ', content: 'Nội dung cũ' };
    expect(inRequest('en', () => localizeNotification(legacy))).toBe(legacy);
  });
});
