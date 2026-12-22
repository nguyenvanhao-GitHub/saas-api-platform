import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import { VietQrRules } from '../domain/vietqr.rules';
import { VietQrCallbackDto } from '../presentation/http/dto/billing.dto';
import { WebhooksService } from '../../webhooks/application/webhooks.service';
import { t } from '../../../shared/i18n/translate';
import { notificationContent } from '../../../shared/i18n/notifications';

export interface PaymentResult {
  transactionId: string;
  transactionReference: string;
  invoiceId: string;
  amount: number;
  currency: string;
  status: string;
  duplicate: boolean;
}

@Injectable()
export class PaymentsService {
  private readonly usdVndRate: number;
  private readonly enabled: boolean;
  private readonly sandbox: boolean;
  private readonly bank: { id: string; name: string; account: string; holder: string };

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly webhooks: WebhooksService,
    config: ConfigService,
  ) {
    this.usdVndRate = Number(config.get('USD_VND_RATE', 25450));
    this.sandbox = String(config.get('PAYMENTS_SANDBOX', 'false')) === 'true';
    this.enabled = this.sandbox || config.get('PAYMENTS_ENABLED') === 'true';
    this.bank = {
      id: config.get<string>('VIETQR_BANK_ID', 'vietcombank'),
      name: config.get<string>('VIETQR_BANK_NAME', 'Vietcombank'),
      account: config.get<string>('VIETQR_ACCOUNT_NO', '0000000000'),
      holder: config.get<string>('VIETQR_ACCOUNT_NAME', 'SAAS API PLATFORM'),
    };
  }

  get sandboxEnabled() {
    return this.sandbox;
  }

  async vietQrInfo(user: AuthUser, invoiceId: string) {
    if (!this.enabled) throw new ForbiddenException(t('billing.sandbox_off'));
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, organizationId: user.orgId, isDeleted: false },
    });
    if (!invoice) throw new NotFoundException(t('billing.invoice_not_found'));

    const amountVnd =
      invoice.amountVnd != null
        ? Number(invoice.amountVnd)
        : VietQrRules.usdToVnd(Number(invoice.amount), this.usdVndRate);
    const memo = invoice.invoiceNumber;
    const { id, name, account, holder } = this.bank;
    return {
      invoiceNumber: invoice.invoiceNumber,
      amountUsd: Number(invoice.amount),
      amountVnd,
      transferMemo: memo,
      sandbox: this.sandbox,
      ...(this.sandbox
        ? {}
        : {
            bankId: id,
            bankName: name,
            accountNumber: account,
            accountHolderName: holder,
            qrImageUrl:
              `https://img.vietqr.io/image/${id}-${account}-compact2.png` +
              `?amount=${amountVnd}&addInfo=${encodeURIComponent(memo)}&accountName=${encodeURIComponent(holder)}`,
          }),
    };
  }

  /** Bank/aggregator webhook. The signature was already checked by PaymentSignatureGuard. */
  settleVerifiedCallback(dto: VietQrCallbackDto) {
    if (!this.enabled) throw new ForbiddenException(t('billing.sandbox_off'));
    return this.settle(dto);
  }

  /**
   * Sandbox only: lets the demo UI simulate "the customer transferred the
   * money" by running the exact same settlement path a verified webhook uses.
   */
  async simulateTransfer(user: AuthUser, invoiceId: string) {
    if (!this.sandbox) throw new ForbiddenException(t('billing.sandbox_off'));
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, organizationId: user.orgId, isDeleted: false },
    });
    if (!invoice) throw new NotFoundException(t('billing.invoice_not_found'));
    if (invoice.status === 'PAID') throw new ConflictException(t('billing.invoice_already_paid'));
    return this.settle({
      transactionReference: `SANDBOX-${randomUUID().slice(0, 12).toUpperCase()}`,
      amount:
        invoice.amountVnd != null
          ? Number(invoice.amountVnd)
          : VietQrRules.usdToVnd(Number(invoice.amount), this.usdVndRate),
      content: `Thanh toan ${invoice.invoiceNumber}`,
      bankName: 'Sandbox Bank',
    });
  }

  /** Idempotent: the same bank transaction reference is only ever applied once. */
  private async settle(dto: VietQrCallbackDto): Promise<PaymentResult> {
    const existing = await this.prisma.paymentTransaction.findUnique({
      where: { transactionReference: dto.transactionReference },
    });
    if (existing) return this.toResult(existing, true);

    const invoiceNumber = VietQrRules.extractInvoiceNumber(dto.content);
    if (!invoiceNumber) {
      throw new BadRequestException(t('billing.memo_missing'));
    }
    const invoice = await this.prisma.invoice.findFirst({
      where: { invoiceNumber, isDeleted: false },
    });
    if (!invoice)
      throw new NotFoundException(t('billing.invoice_number_not_found', { invoiceNumber }));

    const expectedVnd =
      invoice.amountVnd != null
        ? Number(invoice.amountVnd)
        : VietQrRules.usdToVnd(Number(invoice.amount), this.usdVndRate);
    if (dto.amount < expectedVnd) {
      throw new BadRequestException(
        t('billing.underpaid', { amount: dto.amount, expected: expectedVnd }),
      );
    }

    try {
      const { tx, firstPayment, notified } = await this.prisma.$transaction(async (db) => {
        // Conditional update: of two different transfers for the same invoice,
        // only one can move it to PAID, even when they arrive at the same time.
        const exact = dto.amount === expectedVnd;
        const marked =
          exact &&
          (await db.invoice.updateMany({
            where: { id: invoice.id, status: 'PENDING', isDeleted: false },
            data: { status: 'PAID' },
          }));
        const firstPayment = !!marked && marked.count === 1;
        // Preserve transfers with mismatched amounts or a closed invoice for review.
        const paid =
          firstPayment ||
          (exact &&
            (await db.invoice.findFirst({
              where: { id: invoice.id, status: 'PAID', isDeleted: false },
              select: { id: true },
            })) !== null);
        const status = !paid ? 'REVIEW_REQUIRED' : firstPayment ? 'SUCCESS' : 'DUPLICATE_PAYMENT';
        const created = await db.paymentTransaction.create({
          data: {
            organizationId: invoice.organizationId,
            userId: invoice.userId,
            invoiceId: invoice.id,
            paymentMethod: 'VIETQR_BANK_TRANSFER',
            amount: dto.amount,
            currency: 'VND',
            transactionReference: dto.transactionReference,
            status,
            paymentGatewayResponse: JSON.stringify(dto),
          },
        });
        if (!paid) return { tx: created, firstPayment: false, notified: false };
        await db.notification.create({
          data: firstPayment
            ? {
                userId: invoice.userId,
                ...notificationContent('payment_received', {
                  invoiceNumber: invoice.invoiceNumber,
                }),
                type: 'BILLING',
              }
            : {
                userId: invoice.userId,
                ...notificationContent('duplicate_payment', {
                  invoiceNumber: invoice.invoiceNumber,
                  amount: dto.amount,
                  reference: dto.transactionReference,
                }),
                type: 'WARNING',
              },
        });
        if (firstPayment)
          await this.webhooks.publish(
            invoice.organizationId,
            'invoice.paid',
            {
              invoiceId: invoice.id,
              invoiceNumber: invoice.invoiceNumber,
              amountUsd: Number(invoice.amount),
              paidVnd: dto.amount,
              transactionReference: dto.transactionReference,
            },
            db,
          );
        return { tx: created, firstPayment, notified: true };
      });
      if (notified) {
        this.realtime.emitNotification(invoice.userId, {
          event: firstPayment ? 'invoice:paid' : 'invoice:duplicate_payment',
          invoiceId: invoice.id,
        });
      }
      return this.toResult(tx, false);
    } catch (error) {
      // Two webhook deliveries raced each other: the unique constraint on
      // transaction_reference let only one win. Return the winner.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const winner = await this.prisma.paymentTransaction.findUniqueOrThrow({
          where: { transactionReference: dto.transactionReference },
        });
        return this.toResult(winner, true);
      }
      throw error;
    }
  }

  private toResult(
    tx: {
      id: string;
      transactionReference: string;
      invoiceId: string | null;
      amount: Prisma.Decimal;
      currency: string;
      status: string;
    },
    duplicate: boolean,
  ): PaymentResult {
    return {
      transactionId: tx.id,
      transactionReference: tx.transactionReference,
      invoiceId: tx.invoiceId ?? '',
      amount: Number(tx.amount),
      currency: tx.currency,
      status: tx.status,
      duplicate,
    };
  }
}
