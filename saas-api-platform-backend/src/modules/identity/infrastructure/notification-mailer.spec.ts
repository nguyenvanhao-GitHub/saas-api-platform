import { ConfigService } from '@nestjs/config';
import { Notification } from '@prisma/client';
import { createTransport } from 'nodemailer';
import { notificationContent } from '../../../shared/i18n/notifications';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { GmailDelivery } from './gmail-delivery';
import { NotificationMailer } from './notification-mailer';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

function setup(settings: Record<string, string> = {}) {
  const sendMail = jest.fn().mockResolvedValue({});
  (createTransport as jest.Mock).mockReturnValue({ sendMail });
  const options: Record<string, string> = {
    NODE_ENV: 'production',
    MAIL_PROVIDER: 'gmail',
    GMAIL_USER: 'sender@example.test',
    GMAIL_APP_PASSWORD: 'x'.repeat(16),
    MAIL_CONSOLE_URL: 'https://console.test',
    ...settings,
  };
  const config = {
    get: (key: string) => options[key],
    getOrThrow: (key: string) => options[key],
  } as unknown as ConfigService;
  const notification = {
    findMany: jest.fn(),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const prisma = { notification } as unknown as PrismaService;
  const mailer = new NotificationMailer(new GmailDelivery(config, prisma), prisma);
  const queue = (user: { email: string; locale: string }, overrides: Partial<Notification> = {}) =>
    notification.findMany.mockResolvedValue([
      {
        id: 'n-1',
        emailAttempts: 0,
        ...notificationContent('ticket_reply', { code: 'ITSM-1', title: '<b>Lỗi</b> 502' }),
        ...overrides,
        user,
      },
    ]);
  return { mailer, notification, sendMail, queue };
}
const customer = { email: 'customer@example.test', locale: 'ja' };

describe('NotificationMailer', () => {
  beforeEach(() => jest.clearAllMocks());

  it('emails the notification in the language of the account, with a link to its page', async () => {
    const { mailer, notification, sendMail, queue } = setup();
    queue(customer);
    await mailer.dispatch();

    const [mail] = sendMail.mock.calls[0];
    expect(mail.to).toEqual({ name: '', address: customer.email });
    expect(mail.subject).toContain('チケットITSM-1に新しい返信があります');
    expect(mail.text).toContain('https://console.test/support-tickets');
    expect(notification.updateMany).toHaveBeenLastCalledWith({
      where: { id: 'n-1', emailAttempts: 1 },
      data: { emailNextAt: null, emailedAt: expect.any(Date) },
    });
  });

  it('never lets a ticket title become markup in the email', async () => {
    const { mailer, sendMail, queue } = setup();
    queue(customer);
    await mailer.dispatch();
    expect(sendMail.mock.calls[0][0].html).toContain('&lt;b&gt;Lỗi&lt;/b&gt; 502');
    expect(sendMail.mock.calls[0][0].html).not.toContain('<b>Lỗi');
  });

  it('only looks for recent mail to confirmed, active accounts', async () => {
    const { mailer, notification, queue } = setup();
    queue(customer);
    await mailer.dispatch();
    const { where } = notification.findMany.mock.calls[0][0];
    expect(where.user).toEqual({ isDeleted: false, status: 'ACTIVE', verifiedAt: { not: null } });
    const age = Date.now() - where.createdAt.gt.getTime();
    expect(Math.round(age / 3600_000)).toBe(24);
  });

  it('leaves the message to the worker that took it first', async () => {
    const { mailer, notification, sendMail, queue } = setup();
    queue(customer);
    notification.updateMany.mockResolvedValueOnce({ count: 0 });
    await mailer.dispatch();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('tries again later, and gives up after five attempts', async () => {
    const { mailer, notification, sendMail, queue } = setup();
    sendMail.mockRejectedValue(new Error('smtp down'));
    queue(customer);
    await mailer.dispatch();
    expect(notification.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: { emailNextAt: expect.any(Date) } }),
    );
    queue(customer, { emailAttempts: 4 });
    await mailer.dispatch();
    expect(notification.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: { emailNextAt: null } }),
    );
  });

  it('takes mail for other people off the queue outside production', async () => {
    const { mailer, notification, sendMail, queue } = setup({ NODE_ENV: 'development' });
    queue(customer);
    await mailer.dispatch();
    expect(sendMail).not.toHaveBeenCalled();
    expect(notification.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: { emailNextAt: null } }),
    );
  });

  it.each<Record<string, string>>([{ MAIL_PROVIDER: 'disabled' }, { NODE_ENV: 'test' }])(
    'does nothing with %p',
    async (settings) => {
      const { mailer, notification } = setup(settings);
      await mailer.dispatch();
      expect(notification.findMany).not.toHaveBeenCalled();
    },
  );
});
