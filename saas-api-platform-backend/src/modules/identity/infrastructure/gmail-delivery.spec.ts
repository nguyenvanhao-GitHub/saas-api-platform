import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import { createTransport } from 'nodemailer';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { envSchema } from '../../../config/env.validation';
import { GmailDelivery } from './gmail-delivery';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));
const sender = 'owner@example.test';
const settings = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://localhost/local',
  MAIL_PROVIDER: 'gmail',
  GMAIL_USER: sender,
  MAIL_CONSOLE_URL: 'http://localhost',
  GMAIL_APP_PASSWORD: 'x'.repeat(16),
  MAIL_TOKEN_SECRET: 'a'.repeat(64),
};
function setup(overrides: Record<string, string> = {}) {
  const sendMail = jest.fn().mockResolvedValue({ accepted: [sender] });
  (createTransport as jest.Mock).mockReturnValue({ sendMail });
  const db = {
    emailAction: { findMany: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
  };
  // Isolate the simulated developer config from Jest's NODE_ENV=test.
  const options: Record<string, string> = { ...settings, ...overrides };
  const gmail = new GmailDelivery(
    {
      get: (key: string) => options[key],
      getOrThrow: (key: string) => options[key],
    } as unknown as ConfigService,
    db as unknown as PrismaService,
  );
  const token = gmail.token(sender, 'RESET', 'nonce');
  const action = {
    digest: createHash('sha256').update(token).digest('hex'),
    email: sender,
    deliveryNonce: 'nonce',
    locale: 'vi',
    purpose: 'RESET',
    attempts: 0,
  };
  db.emailAction.findMany.mockResolvedValue([action]);
  return { db: db.emailAction, action, token, sendMail, gmail };
}
describe('Gmail delivery', () => {
  beforeEach(() => jest.clearAllMocks());
  it('validates the sender, origin, separate key and password together', () => {
    expect(envSchema.safeParse(settings).success).toBe(true);
    for (const invalid of [
      { GMAIL_APP_PASSWORD: '' },
      { MAIL_TOKEN_SECRET: '' },
      { MAIL_CONSOLE_URL: 'http://public.example' },
      { MAIL_CONSOLE_URL: 'https://console.test/path' },
      { GMAIL_USER: 'missing' },
    ]) {
      expect(envSchema.safeParse({ ...settings, ...invalid }).success).toBe(false);
    }
  });
  it('prevents delivery in automated test mode even with inherited settings', async () => {
    const { gmail, db } = setup({ NODE_ENV: 'test' });
    await gmail.dispatch();
    expect(db.findMany).not.toHaveBeenCalled();
    expect(createTransport).not.toHaveBeenCalled();
  });
  it('sends only to the configured developer in local mode and clears the nonce', async () => {
    const { gmail, db, sendMail, token } = setup();
    expect(gmail.allows('elsewhere@example.test')).toBe(false);
    await gmail.dispatch();
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: { name: '', address: sender },
        text: expect.stringContaining('http://localhost/forgot-password#' + token),
      }),
    );
    expect(db.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ sentAt: expect.any(Date), deliveryNonce: null }),
      }),
    );
  });
  it('skips messages leased by another worker', async () => {
    const { gmail, db, sendMail } = setup();
    db.updateMany.mockResolvedValueOnce({ count: 0 });
    await gmail.dispatch();
    expect(sendMail).not.toHaveBeenCalled();
  });
  it('retries transient failures and stops at five attempts', async () => {
    const { gmail, db, sendMail, action } = setup();
    sendMail.mockRejectedValue(new Error('temporary smtp error'));
    await gmail.dispatch();
    expect(db.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: { nextSendAt: expect.any(Date) } }),
    );
    action.attempts = 4;
    await gmail.dispatch();
    expect(db.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: { nextSendAt: null, deliveryNonce: null } }),
    );
  });
  it('drops a queued action if its digest no longer matches after key rotation', async () => {
    const { gmail, action, sendMail } = setup();
    action.digest = 'different';
    await gmail.dispatch();
    expect(sendMail).not.toHaveBeenCalled();
  });
});
