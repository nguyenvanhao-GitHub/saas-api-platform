import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Invoice, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { toPageResponse } from '../../../shared/http/api-response';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { NotifierService } from '../../../shared/realtime/notifier.service';
import { VietQrRules } from '../domain/vietqr.rules';
import {
  ListPaymentsQuery,
  ResolvePaymentDto,
  VietQrCallbackDto,
} from '../presentation/http/dto/billing.dto';
import { WebhooksService } from '../../webhooks/application/webhooks.service';
import { t } from '../../../shared/i18n/translate';

export interface PaymentResult {
  transactionId: string;
  transactionReference: string;
  invoiceId: string;
  amount: number;
  currency: string;
  status: string;
  duplicate: boolean;
}

/** Transfers an administrator still has to look at. */
const OPEN_STATUSES = ['REVIEW_REQUIRED', 'DUPLICATE_PAYMENT'];

const REVIEW_INCLUDE = {
  organization: { select: { id: true, name: true, slug: true } },
  invoice: { select: { id: true, invoiceNumber: true, status: true, amountVnd: true } },
} as const;

type TransferRow = Prisma.PaymentTransactionGetPayload<{ include: typeof REVIEW_INCLUDE }>;

/** The transfer with the memo the customer typed, which tells what it was meant for. */
function toReview(row: TransferRow) {
  const sent = JSON.parse(row.paymentGatewayResponse ?? '{}') as Partial<VietQrCallbackDto>;
  return {
    id: row.id,
    transactionReference: row.transactionReference,
    amount: Number(row.amount),
    currency: row.currency,
    status: row.status,
    memo: sent.content ?? null,
    bankName: sent.bankName ?? null,
    createdAt: row.createdAt,
    resolvedBy: row.updatedBy,
    organization: row.organization,
    invoice: row.invoice && { ...row.invoice, amountVnd: Number(row.invoice.amountVnd ?? 0) },
  };
}

@Injectable()
export class PaymentsService {
  private readonly usdVndRate: number;
  private readonly enabled: boolean;
  private readonly sandbox: boolean;
  private readonly bank: { id: string; name: string; account: string; holder: string };

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: NotifierService,
    private readonly webhooks: WebhooksService,
    private readonly audit: AuditService,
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

  /** Whether an invoice can be paid here, and whether paying is only a simulation. */
  get options() {
    return { enabled: this.enabled, sandbox: this.sandbox };
  }

  private dueVnd(invoice: Pick<Invoice, 'amount' | 'amountVnd'>): number {
    return invoice.amountVnd != null
      ? Number(invoice.amountVnd)
      : VietQrRules.usdToVnd(Number(invoice.amount), this.usdVndRate);
  }

  async vietQrInfo(user: AuthUser, invoiceId: string) {
    if (!this.enabled) throw new ForbiddenException(t('billing.sandbox_off'));
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, organizationId: user.orgId, isDeleted: false },
    });
    if (!invoice) throw new NotFoundException(t('billing.invoice_not_found'));

    const amountVnd = this.dueVnd(invoice);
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
      amount: this.dueVnd(invoice),
      content: `Thanh toan ${invoice.invoiceNumber}`,
      bankName: 'Sandbox Bank',
    });
  }

  /**
   * Idempotent: the same bank transaction reference is only ever applied once. Money
   * that arrived is always recorded; what does not match one unpaid invoice exactly
   * waits for an administrator instead of being refused.
   */
  private async settle(dto: VietQrCallbackDto): Promise<PaymentResult> {
    const { transactionReference: reference, amount } = dto;
    const existing = await this.prisma.paymentTransaction.findUnique({
      where: { transactionReference: reference },
    });
    if (existing) return this.toResult(existing, true);

    const invoiceNumber = VietQrRules.extractInvoiceNumber(dto.content);
    const invoice = invoiceNumber
      ? await this.prisma.invoice.findFirst({ where: { invoiceNumber, isDeleted: false } })
      : null;
    const expected = invoice ? this.dueVnd(invoice) : null;
    const customer = invoice && (await this.customer(invoice));

    try {
      const { tx, status, admins } = await this.prisma.$transaction(async (db) => {
        const status =
          invoice && amount === expected ? await this.markPaid(db, invoice.id) : 'REVIEW_REQUIRED';
        const tx = await db.paymentTransaction.create({
          data: {
            organizationId: invoice?.organizationId,
            userId: invoice?.userId,
            invoiceId: invoice?.id,
            paymentMethod: 'VIETQR_BANK_TRANSFER',
            amount,
            currency: 'VND',
            transactionReference: reference,
            status,
            paymentGatewayResponse: JSON.stringify(dto),
          },
        });
        if (invoice && status === 'SUCCESS') await this.paid(db, invoice, amount, reference);
        if (invoice && customer && status === 'DUPLICATE_PAYMENT') {
          const params = { invoiceNumber: invoice.invoiceNumber, amount, reference };
          await this.notifier.store([customer], 'duplicate_payment', params, 'WARNING', db);
        }
        if (invoice && customer && status === 'REVIEW_REQUIRED') {
          const params = { invoiceNumber: invoice.invoiceNumber, amount, expected: expected ?? 0 };
          await this.notifier.store([customer], 'payment_mismatch', params, 'WARNING', db);
        }
        const admins = status === 'SUCCESS' ? [] : await this.notifier.adminIds(db);
        await this.notifier.store(admins, 'payment_review', { amount, reference }, 'WARNING', db);
        return { tx, status, admins };
      });
      if (invoice && customer) {
        const event = {
          SUCCESS: 'invoice:paid',
          DUPLICATE_PAYMENT: 'invoice:duplicate_payment',
          REVIEW_REQUIRED: 'invoice:payment_review',
        }[status];
        this.notifier.announce([customer], { event, invoiceId: invoice.id });
      }
      this.notifier.announce(admins, { event: 'payment:review' });
      return this.toResult(tx, false);
    } catch (error) {
      // Two webhook deliveries raced each other: the unique constraint on
      // transaction_reference let only one win. Return the winner.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const winner = await this.prisma.paymentTransaction.findUniqueOrThrow({
          where: { transactionReference: reference },
        });
        return this.toResult(winner, true);
      }
      throw error;
    }
  }

  /**
   * Conditional update: of two transfers for the same invoice only one can move it to
   * PAID, even when they arrive at the same time.
   */
  private async markPaid(db: Prisma.TransactionClient, invoiceId: string) {
    const { count } = await db.invoice.updateMany({
      where: { id: invoiceId, status: 'PENDING', isDeleted: false },
      data: { status: 'PAID' },
    });
    if (count === 1) return 'SUCCESS' as const;
    const paid = await db.invoice.findFirst({
      where: { id: invoiceId, status: 'PAID', isDeleted: false },
      select: { id: true },
    });
    return paid ? ('DUPLICATE_PAYMENT' as const) : ('REVIEW_REQUIRED' as const);
  }

  private customer({ organizationId, userId }: Invoice, db?: Prisma.TransactionClient) {
    return this.notifier.memberOrOwner(organizationId, userId, db);
  }

  /** Tells the customer, in the console and by webhook, that an invoice was paid. */
  private async paid(
    db: Prisma.TransactionClient,
    invoice: Invoice,
    paidVnd: number,
    transactionReference: string,
  ): Promise<void> {
    const { id: invoiceId, invoiceNumber } = invoice;
    await this.notifier.store(
      [await this.customer(invoice, db)],
      'payment_received',
      { invoiceNumber },
      'BILLING',
      db,
    );
    await this.webhooks.publish(
      invoice.organizationId,
      'invoice.paid',
      {
        invoiceId,
        invoiceNumber,
        amountUsd: Number(invoice.amount),
        paidVnd,
        transactionReference,
      },
      db,
    );
  }

  /** Bank transfers for the administrator, by default those that still need a decision. */
  async review(query: ListPaymentsQuery) {
    const where = {
      isDeleted: false,
      status: query.view === 'ALL' ? undefined : { in: OPEN_STATUSES },
    };
    const [rows, total] = await Promise.all([
      this.prisma.paymentTransaction.findMany({
        where,
        include: REVIEW_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: query.skip,
        take: query.size,
      }),
      this.prisma.paymentTransaction.count({ where }),
    ]);
    return toPageResponse(rows.map(toReview), total, query.page, query.size);
  }

  /**
   * Closes a transfer that waited for a decision: APPLY counts it towards an invoice
   * and marks that paid, REFUND records that the money went back. The refund itself
   * happens at the bank.
   */
  async resolve(admin: AuthUser, id: string, dto: ResolvePaymentDto) {
    const transfer = await this.prisma.paymentTransaction.findFirst({
      where: { id, isDeleted: false },
    });
    if (!transfer) throw new NotFoundException(t('billing.payment_not_found'));
    const apply = dto.action === 'APPLY';
    const invoice = apply ? await this.invoiceFor(transfer.invoiceId, dto.invoiceNumber) : null;

    const { row, nowPaid } = await this.prisma.$transaction(async (db) => {
      const { count } = await db.paymentTransaction.updateMany({
        where: { id, status: { in: OPEN_STATUSES } },
        data: {
          status: apply ? 'APPLIED' : 'REFUNDED',
          updatedBy: admin.email,
          ...(invoice && {
            invoiceId: invoice.id,
            organizationId: invoice.organizationId,
            userId: invoice.userId,
          }),
        },
      });
      if (count === 0) throw new ConflictException(t('billing.payment_resolved'));
      let nowPaid = false;
      if (invoice) {
        // An invoice that is already paid may get a second part of the same payment.
        const outcome = await this.markPaid(db, invoice.id);
        if (outcome === 'REVIEW_REQUIRED')
          throw new ConflictException(t('billing.invoice_not_payable'));
        nowPaid = outcome === 'SUCCESS';
        if (nowPaid) {
          await this.paid(db, invoice, Number(transfer.amount), transfer.transactionReference);
        }
      }
      const target = invoice ? ` -> ${invoice.invoiceNumber}` : '';
      await this.audit.record(
        { ...admin, orgId: invoice?.organizationId ?? transfer.organizationId ?? undefined },
        {
          action: apply ? 'PAYMENT_APPLIED' : 'PAYMENT_REFUNDED',
          resourceType: 'PAYMENT',
          resourceId: id,
          description: `${transfer.transactionReference} ${Number(transfer.amount)} VND${target}${dto.note ? `: ${dto.note}` : ''}`,
        },
        db,
      );
      const row = await db.paymentTransaction.findUniqueOrThrow({
        where: { id },
        include: REVIEW_INCLUDE,
      });
      return { row, nowPaid };
    });
    if (invoice && nowPaid) {
      const customer = await this.customer(invoice);
      this.notifier.announce([customer], { event: 'invoice:paid', invoiceId: invoice.id });
    }
    return toReview(row);
  }

  private async invoiceFor(invoiceId: string | null, invoiceNumber?: string): Promise<Invoice> {
    if (!invoiceId && !invoiceNumber) {
      throw new BadRequestException(t('billing.payment_needs_invoice'));
    }
    const invoice = await this.prisma.invoice.findFirst({
      where: invoiceNumber
        ? { invoiceNumber, isDeleted: false }
        : { id: invoiceId!, isDeleted: false },
    });
    if (!invoice) throw new NotFoundException(t('billing.invoice_not_found'));
    return invoice;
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
