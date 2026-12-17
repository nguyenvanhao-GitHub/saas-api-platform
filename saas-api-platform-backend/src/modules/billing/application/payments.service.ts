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
    this.bank = {
      id: config.get<string>('VIETQR_BANK_ID', 'vietcombank'),
      name: config.get<string>('VIETQR_BANK_NAME', 'Vietcombank'),
      account: config.get<string>('VIETQR_ACCOUNT_NO', '0000000000'),
      holder: config.get<string>('VIETQR_ACCOUNT_NAME', 'SAAS API PLATFORM'),
    };
  }

  async vietQrInfo(user: AuthUser, invoiceId: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, organizationId: user.orgId, isDeleted: false },
    });
    if (!invoice) throw new NotFoundException(t('billing.invoice_not_found'));

    const amountVnd = VietQrRules.usdToVnd(Number(invoice.amount), this.usdVndRate);
    const memo = invoice.invoiceNumber;
    const { id, name, account, holder } = this.bank;
    return {
      invoiceNumber: invoice.invoiceNumber,
      amountUsd: Number(invoice.amount),
      amountVnd,
      bankId: id,
      bankName: name,
      accountNumber: account,
      accountHolderName: holder,
      transferMemo: memo,
      qrImageUrl:
        `https://img.vietqr.io/image/${id}-${account}-compact2.png` +
        `?amount=${amountVnd}&addInfo=${encodeURIComponent(memo)}&accountName=${encodeURIComponent(holder)}`,
      sandbox: this.sandbox,
    };
  }

  /** Bank/aggregator webhook. The signature was already checked by PaymentSignatureGuard. */
  settleVerifiedCallback(dto: VietQrCallbackDto) {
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
      amount: VietQrRules.usdToVnd(Number(invoice.amount), this.usdVndRate),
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

    const expectedVnd = VietQrRules.usdToVnd(Number(invoice.amount), this.usdVndRate);
    if (dto.amount < expectedVnd) {
      throw new BadRequestException(
        t('billing.underpaid', { amount: dto.amount, expected: expectedVnd }),
      );
    }

    try {
      const { tx, firstPayment } = await this.prisma.$transaction(async (db) => {
        // Conditional update: of two different transfers for the same invoice,
        // only one can move it to PAID, even when they arrive at the same time.
        const marked = await db.invoice.updateMany({
          where: { id: invoice.id, status: { not: 'PAID' } },
          data: { status: 'PAID' },
        });
        const firstPayment = marked.count === 1;
        const created = await db.paymentTransaction.create({
          data: {
            organizationId: invoice.organizationId,
            userId: invoice.userId,
            invoiceId: invoice.id,
            paymentMethod: 'VIETQR_BANK_TRANSFER',
            amount: dto.amount,
            currency: 'VND',
            transactionReference: dto.transactionReference,
            // The money arrived either way; a second transfer must be refunded.
            status: firstPayment ? 'SUCCESS' : 'DUPLICATE_PAYMENT',
            paymentGatewayResponse: JSON.stringify(dto),
          },
        });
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
        return { tx: created, firstPayment };
      });
      if (firstPayment) {
        this.realtime.emitNotification(invoice.userId, {
          event: 'invoice:paid',
          invoiceId: invoice.id,
        });
        await this.webhooks.publish(invoice.organizationId, 'invoice.paid', {
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          amountUsd: Number(invoice.amount),
          paidVnd: dto.amount,
          transactionReference: dto.transactionReference,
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
