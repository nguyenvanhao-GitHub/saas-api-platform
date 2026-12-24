import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { AuditService } from '../../../shared/audit/audit.service';
import { NotifierService } from '../../../shared/realtime/notifier.service';
import { WebhooksService } from '../../webhooks/application/webhooks.service';
import { PaymentsService } from './payments.service';

const RATE = 25_000;
const invoice = {
  id: 'inv-1',
  organizationId: 'org-1',
  userId: 'user-1',
  invoiceNumber: 'INV-2026-0007',
  amount: new Prisma.Decimal('19.99'),
  status: 'PENDING',
  isDeleted: false,
};
const user = { userId: 'user-1', orgId: 'org-1', email: 'dev@test.local' } as AuthUser;

interface StoredTx {
  id: string;
  transactionReference: string;
  invoiceId: string;
  amount: Prisma.Decimal;
  currency: string;
  status: string;
}

function setup(
  options: { sandbox?: boolean; raceOnCreate?: boolean; invoiceStatus?: string } = {},
) {
  const transactions = new Map<string, StoredTx>();
  const invoiceUpdates: unknown[] = [];
  const state = { invoiceStatus: options.invoiceStatus ?? 'PENDING' };
  const db = {
    paymentTransaction: {
      create: jest.fn(({ data }: { data: StoredTx & { amount: number } }) => {
        if (options.raceOnCreate) {
          // Another delivery committed the same reference a moment earlier.
          transactions.set(data.transactionReference, {
            ...data,
            id: 'tx-winner',
            amount: new Prisma.Decimal(data.amount),
          });
          return Promise.reject(
            new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
              code: 'P2002',
              clientVersion: 'test',
            }),
          );
        }
        const stored = {
          ...data,
          id: `tx-${transactions.size + 1}`,
          amount: new Prisma.Decimal(data.amount),
        };
        transactions.set(data.transactionReference, stored);
        return Promise.resolve(stored);
      }),
    },
    invoice: {
      findFirst: jest.fn(() =>
        Promise.resolve(state.invoiceStatus === 'PAID' ? { id: 'inv-1' } : null),
      ),
      updateMany: jest.fn((args: { where: { id: string } }) => {
        invoiceUpdates.push(args);
        if (state.invoiceStatus !== 'PENDING') return Promise.resolve({ count: 0 });
        state.invoiceStatus = 'PAID';
        return Promise.resolve({ count: 1 });
      }),
    },
  };
  const prisma = {
    ...db,
    invoice: {
      ...db.invoice,
      findFirst: jest.fn(({ where }: { where: { id?: string; invoiceNumber?: string } }) =>
        Promise.resolve(
          where.id === invoice.id || where.invoiceNumber === invoice.invoiceNumber
            ? { ...invoice, status: state.invoiceStatus }
            : null,
        ),
      ),
    },
    paymentTransaction: {
      ...db.paymentTransaction,
      findUnique: jest.fn(({ where }: { where: { transactionReference: string } }) =>
        Promise.resolve(
          options.raceOnCreate ? null : (transactions.get(where.transactionReference) ?? null),
        ),
      ),
      findUniqueOrThrow: jest.fn(({ where }: { where: { transactionReference: string } }) =>
        Promise.resolve(transactions.get(where.transactionReference)),
      ),
    },
    $transaction: jest.fn((work: (tx: typeof db) => Promise<unknown>) => work(db)),
  };
  const notifier = {
    adminIds: jest.fn().mockResolvedValue(['admin-1']),
    memberOrOwner: jest.fn((_organizationId: string, userId: string) => Promise.resolve(userId)),
    store: jest.fn().mockResolvedValue(undefined),
    announce: jest.fn(),
  };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const webhooks = { publish: jest.fn().mockResolvedValue(undefined) };
  const config = {
    get: (key: string, fallback?: unknown) =>
      ({
        PAYMENTS_ENABLED: 'true',
        USD_VND_RATE: RATE,
        PAYMENTS_SANDBOX: options.sandbox ? 'true' : 'false',
      })[key] ?? fallback,
  };
  const service = new PaymentsService(
    prisma as unknown as PrismaService,
    notifier as unknown as NotifierService,
    webhooks as unknown as WebhooksService,
    audit as unknown as AuditService,
    config as unknown as ConfigService,
  );
  /** Which notification each group of people got. */
  const told = () => notifier.store.mock.calls.map(([ids, key]) => [key, ...ids]);
  return {
    service,
    prisma,
    db,
    notifier,
    told,
    audit,
    webhooks,
    transactions,
    invoiceUpdates,
    state,
  };
}

const callback = (
  overrides: Partial<{ transactionReference: string; amount: number; content: string }> = {},
) => ({
  transactionReference: 'FT26001',
  amount: 499_750, // 19.99 USD at 25,000
  content: 'thanh toan inv-2026-0007 cam on',
  bankName: 'Vietcombank',
  ...overrides,
});

describe('PaymentsService', () => {
  describe('settling a bank transfer', () => {
    it('marks the invoice paid, notifies the user and publishes invoice.paid', async () => {
      const { service, invoiceUpdates, notifier, webhooks } = setup();
      const result = await service.settleVerifiedCallback(callback());

      expect(result).toMatchObject({
        invoiceId: 'inv-1',
        amount: 499_750,
        currency: 'VND',
        status: 'SUCCESS',
        duplicate: false,
      });
      expect(invoiceUpdates).toEqual([
        { where: { id: 'inv-1', status: 'PENDING', isDeleted: false }, data: { status: 'PAID' } },
      ]);
      expect(notifier.announce).toHaveBeenCalledWith(['user-1'], {
        event: 'invoice:paid',
        invoiceId: 'inv-1',
      });
      expect(webhooks.publish).toHaveBeenCalledWith(
        'org-1',
        'invoice.paid',
        expect.objectContaining({ invoiceNumber: 'INV-2026-0007', paidVnd: 499_750 }),
        expect.any(Object),
      );
    });

    it('applies the same bank reference only once', async () => {
      const { service, db, webhooks } = setup();
      await service.settleVerifiedCallback(callback());
      const replay = await service.settleVerifiedCallback(callback());

      expect(replay.duplicate).toBe(true);
      expect(db.paymentTransaction.create).toHaveBeenCalledTimes(1);
      expect(webhooks.publish).toHaveBeenCalledTimes(1);
    });

    it('returns the winner when two deliveries race on the unique reference', async () => {
      const { service, webhooks } = setup({ raceOnCreate: true });
      const result = await service.settleVerifiedCallback(callback());
      expect(result).toMatchObject({ transactionId: 'tx-winner', duplicate: true });
      expect(webhooks.publish).not.toHaveBeenCalled();
    });

    it('records a second transfer for a paid invoice as a refund case, without re-announcing it', async () => {
      const { service, db, webhooks, notifier, told } = setup();
      await service.settleVerifiedCallback(callback());
      const second = await service.settleVerifiedCallback(
        callback({ transactionReference: 'FT26002' }),
      );

      expect(second).toMatchObject({ status: 'DUPLICATE_PAYMENT', duplicate: false });
      expect(db.paymentTransaction.create).toHaveBeenCalledTimes(2);
      expect(webhooks.publish).toHaveBeenCalledTimes(1);
      expect(notifier.announce).toHaveBeenCalledWith(
        ['user-1'],
        expect.objectContaining({ event: 'invoice:duplicate_payment' }),
      );
      expect(told().slice(-2)).toEqual([
        ['duplicate_payment', 'user-1'],
        ['payment_review', 'admin-1'],
      ]);
    });

    it.each([
      ['names no invoice', 'chuyen tien'],
      ['names an unknown invoice', 'INV-2026-9999'],
    ])('keeps money whose memo %s, for an administrator to match', async (_label, content) => {
      const { service, db, told } = setup();
      const result = await service.settleVerifiedCallback(callback({ content }));
      expect(result).toMatchObject({ status: 'REVIEW_REQUIRED', invoiceId: '' });
      expect(db.paymentTransaction.create.mock.calls[0][0].data).toMatchObject({
        organizationId: undefined,
        amount: 499_750,
      });
      expect(told()).toEqual([['payment_review', 'admin-1']]);
    });

    it.each([
      ['one dong too little', 'PENDING', 499_749],
      ['one dong too much', 'PENDING', 499_751],
      ['the right amount for a cancelled invoice', 'CANCELLED', 499_750],
    ])(
      'keeps %s for review and leaves the invoice alone',
      async (_label, invoiceStatus, amount) => {
        const { service, webhooks, told, transactions, state } = setup({ invoiceStatus });
        const result = await service.settleVerifiedCallback(callback({ amount }));
        expect(result.status).toBe('REVIEW_REQUIRED');
        expect((await service.settleVerifiedCallback(callback({ amount }))).duplicate).toBe(true);
        expect(transactions.size).toBe(1);
        expect(state.invoiceStatus).toBe(invoiceStatus);
        expect(webhooks.publish).not.toHaveBeenCalled();
        expect(told()).toEqual([
          ['payment_mismatch', 'user-1'],
          ['payment_review', 'admin-1'],
        ]);
      },
    );
  });

  describe('deciding on a transfer that did not match', () => {
    const admin = { userId: 'admin-1', orgId: 'org-0', email: 'admin@test.local' } as AuthUser;
    const waiting = {
      id: 'tx-9',
      transactionReference: 'FT9',
      amount: new Prisma.Decimal(400_000),
      invoiceId: null as string | null,
      organizationId: null as string | null,
      status: 'REVIEW_REQUIRED',
    };
    const review = (options: Parameters<typeof setup>[0] = {}, transfer = waiting) => {
      const all = setup(options);
      const update = jest.fn().mockResolvedValue({ count: 1 });
      Object.assign(all.prisma.paymentTransaction, {
        findFirst: jest.fn().mockResolvedValue(transfer),
      });
      Object.assign(all.db.paymentTransaction, {
        updateMany: update,
        findUniqueOrThrow: jest.fn(() =>
          Promise.resolve({ ...transfer, ...update.mock.calls[0][0].data, invoice: null }),
        ),
      });
      return { ...all, update };
    };

    it('applies it to the invoice the administrator names, which is then paid', async () => {
      const { service, update, state, webhooks, audit } = review();
      const result = await service.resolve(admin, 'tx-9', {
        action: 'APPLY',
        invoiceNumber: 'INV-2026-0007',
        note: 'agreed by phone',
      });
      expect(result.status).toBe('APPLIED');
      expect(state.invoiceStatus).toBe('PAID');
      expect(update.mock.calls[0][0].data).toMatchObject({
        invoiceId: 'inv-1',
        organizationId: 'org-1',
      });
      expect(webhooks.publish).toHaveBeenCalledTimes(1);
      expect(audit.record.mock.calls[0].slice(0, 2)).toMatchObject([
        { orgId: 'org-1', email: 'admin@test.local' },
        {
          action: 'PAYMENT_APPLIED',
          description: 'FT9 400000 VND -> INV-2026-0007: agreed by phone',
        },
      ]);
    });

    it('takes the second part of a payment without announcing it twice', async () => {
      const { service, webhooks } = review(
        { invoiceStatus: 'PAID' },
        { ...waiting, invoiceId: 'inv-1' },
      );
      await expect(service.resolve(admin, 'tx-9', { action: 'APPLY' })).resolves.toBeDefined();
      expect(webhooks.publish).not.toHaveBeenCalled();
    });

    it('records a refund without touching any invoice', async () => {
      const { service, invoiceUpdates, audit } = review();
      const result = await service.resolve(admin, 'tx-9', { action: 'REFUND' });
      expect(result.status).toBe('REFUNDED');
      expect(invoiceUpdates).toEqual([]);
      expect(audit.record.mock.calls[0][1].action).toBe('PAYMENT_REFUNDED');
    });

    it('refuses without an invoice, for a cancelled one, and a second time', async () => {
      await expect(
        review().service.resolve(admin, 'tx-9', { action: 'APPLY' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        review({ invoiceStatus: 'CANCELLED' }).service.resolve(admin, 'tx-9', {
          action: 'APPLY',
          invoiceNumber: 'INV-2026-0007',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
      const again = review();
      again.update.mockResolvedValue({ count: 0 });
      await expect(
        again.service.resolve(admin, 'tx-9', { action: 'REFUND' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('VietQR details', () => {
    it('converts the amount in integer cents and puts the invoice number in the memo', async () => {
      const { service } = setup();
      const info = await service.vietQrInfo(user, 'inv-1');
      expect(info).toMatchObject({
        amountUsd: 19.99,
        amountVnd: 499_750,
        transferMemo: 'INV-2026-0007',
      });
      expect(info.qrImageUrl).toContain('amount=499750');
    });

    it("does not reveal someone else's invoice", async () => {
      const { service } = setup();
      await expect(service.vietQrInfo(user, 'inv-other')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('sandbox transfer', () => {
    it('is refused when sandbox mode is off', async () => {
      const { service } = setup({ sandbox: false });
      await expect(service.simulateTransfer(user, 'inv-1')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('refuses to simulate a transfer for an invoice that is already paid', async () => {
      const { service } = setup({ sandbox: true, invoiceStatus: 'PAID' });
      await expect(service.simulateTransfer(user, 'inv-1')).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('runs the same settlement path with the exact amount due', async () => {
      const { service, db } = setup({ sandbox: true });
      const result = await service.simulateTransfer(user, 'inv-1');
      expect(result.amount).toBe(499_750);
      expect(result.transactionReference).toMatch(/^SANDBOX-/);
      expect(db.invoice.updateMany).toHaveBeenCalled();
    });
  });
});
