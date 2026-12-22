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
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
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
    notification: { create: jest.fn().mockResolvedValue({}) },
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
  const realtime = { emitNotification: jest.fn() };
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
    realtime as unknown as RealtimeGateway,
    webhooks as unknown as WebhooksService,
    config as unknown as ConfigService,
  );
  return { service, prisma, db, realtime, webhooks, transactions, invoiceUpdates, state };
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
      const { service, invoiceUpdates, realtime, webhooks } = setup();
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
      expect(realtime.emitNotification).toHaveBeenCalledWith('user-1', {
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
      const { service, db, webhooks, realtime } = setup();
      await service.settleVerifiedCallback(callback());
      const second = await service.settleVerifiedCallback(
        callback({ transactionReference: 'FT26002' }),
      );

      expect(second).toMatchObject({ status: 'DUPLICATE_PAYMENT', duplicate: false });
      expect(db.paymentTransaction.create).toHaveBeenCalledTimes(2);
      expect(webhooks.publish).toHaveBeenCalledTimes(1);
      expect(realtime.emitNotification.mock.calls.map(([, event]) => event.event)).toEqual([
        'invoice:paid',
        'invoice:duplicate_payment',
      ]);
      expect(db.notification.create).toHaveBeenLastCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ type: 'WARNING' }) }),
      );
    });

    it('rejects a transfer without an invoice code in the memo', async () => {
      const { service } = setup();
      await expect(
        service.settleVerifiedCallback(callback({ content: 'chuyen tien' })),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a memo that names an unknown invoice', async () => {
      const { service } = setup();
      await expect(
        service.settleVerifiedCallback(callback({ content: 'INV-2026-9999' })),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it.each([
      ['PENDING', 499751],
      ['CANCELLED', 499750],
    ] as const)(
      'preserves an unmatched transfer for review on %s invoices',
      async (invoiceStatus, amount) => {
        const { service, webhooks, realtime, transactions, state } = setup({ invoiceStatus });
        const result = await service.settleVerifiedCallback(callback({ amount }));
        expect(result.status).toBe('REVIEW_REQUIRED');
        expect((await service.settleVerifiedCallback(callback({ amount }))).duplicate).toBe(true);
        expect(transactions.size).toBe(1);
        expect(state.invoiceStatus).toBe(invoiceStatus);
        expect(webhooks.publish).not.toHaveBeenCalled();
        expect(realtime.emitNotification).not.toHaveBeenCalled();
      },
    );
    it('rejects an underpayment and leaves the invoice unpaid', async () => {
      const { service, invoiceUpdates } = setup();
      await expect(
        service.settleVerifiedCallback(callback({ amount: 499_749 })),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(invoiceUpdates).toEqual([]);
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
