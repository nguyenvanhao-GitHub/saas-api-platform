import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { v4 as uuidv4 } from 'uuid';
import {
  AuthUserPayload,
  CurrentUser,
  JwtAuthGuard,
} from '../../core/auth/auth-guards';
import { GatewayEventsGateway } from '../../core/events/gateway-events.gateway';
import { ok } from '../../core/http/api-response';
import { PrismaService } from '../../core/prisma/prisma.service';

@ApiTags('Payments & VietQR')
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: GatewayEventsGateway,
  ) {}

  @Post('intent')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create payment intent for an invoice' })
  async createIntent(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: { invoiceId: string; paymentMethod?: string },
  ) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: body.invoiceId, userId: user.userId, isDeleted: false },
    });
    if (!invoice) throw new NotFoundException('Không tìm thấy hóa đơn');

    const txRef = `pi_${uuidv4().replace(/-/g, '')}`;
    const clientSecret = `${txRef}_secret_${uuidv4().slice(0, 8)}`;

    const tx = await this.prisma.paymentTransaction.create({
      data: {
        userId: user.userId,
        invoiceId: invoice.id,
        paymentMethod: body.paymentMethod || 'CREDIT_CARD',
        amount: invoice.amount,
        currency: 'USD',
        transactionReference: txRef,
        status: 'PENDING',
        paymentGatewayResponse: JSON.stringify({ client_secret: clientSecret }),
      },
    });

    return ok({
      transactionId: tx.id,
      transactionReference: txRef,
      invoiceId: invoice.id,
      amount: Number(invoice.amount),
      currency: 'USD',
      clientSecret,
      paymentUrl: `https://checkout.saas-platform.com/pay/${txRef}`,
      status: 'PENDING',
    });
  }

  @Post('card/pay')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Pay invoice with international card' })
  async payWithCard(
    @CurrentUser() user: AuthUserPayload,
    @Body()
    body: {
      invoiceId: string;
      cardNumber: string;
      cardHolder: string;
      expiry?: string;
      cvc?: string;
    },
  ) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: body.invoiceId, userId: user.userId, isDeleted: false },
    });
    if (!invoice) throw new NotFoundException('Không tìm thấy hóa đơn');
    if (invoice.status === 'PAID') {
      throw new BadRequestException('Hóa đơn này đã được thanh toán trước đó');
    }

    const txRef = `ch_${uuidv4().replace(/-/g, '')}`;
    const digits = (body.cardNumber || '4242').replace(/\s+/g, '');
    const maskedCard = `**** **** **** ${digits.slice(-4)}`;

    const tx = await this.prisma.paymentTransaction.create({
      data: {
        userId: user.userId,
        invoiceId: invoice.id,
        paymentMethod: 'STRIPE_CARD',
        amount: invoice.amount,
        currency: 'USD',
        transactionReference: txRef,
        status: 'SUCCESS',
        paymentGatewayResponse: JSON.stringify({
          charge_id: txRef,
          card_holder: body.cardHolder,
          card_last4: maskedCard,
          paid: true,
        }),
      },
    });

    await this.prisma.invoice.update({
      where: { id: invoice.id },
      data: { status: 'PAID' },
    });

    const notif = await this.prisma.notification.create({
      data: {
        userId: user.userId,
        title: 'Thanh toán Thẻ Quốc Tế thành công',
        content: `Hóa đơn ${invoice.invoiceNumber} ($${Number(invoice.amount).toFixed(2)} USD) đã thanh toán qua thẻ ${maskedCard}.`,
        type: 'BILLING',
      },
    });
    this.events.emitNotification(user.userId, notif);

    return ok(
      {
        transactionId: tx.id,
        transactionReference: txRef,
        invoiceId: invoice.id,
        amount: Number(invoice.amount),
        currency: 'USD',
        status: 'SUCCESS',
      },
      'Thanh toán thẻ thành công',
    );
  }

  @Get('vietqr/:invoiceId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate dynamic VietQR payment payload' })
  async getVietQr(@Param('invoiceId') invoiceId: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, isDeleted: false },
    });
    if (!invoice) throw new NotFoundException('Không tìm thấy hóa đơn');

    const amountUsd = Number(invoice.amount);
    const amountVnd = Math.round(amountUsd * 25450);
    const bankId = 'vietcombank';
    const bankName = 'Vietcombank (Ngân hàng Ngoại thương Việt Nam)';
    const accountNumber = '9988776655';
    const accountHolderName = 'SAAS API PLATFORM';
    const transferMemo = invoice.invoiceNumber;

    return ok({
      invoiceNumber: invoice.invoiceNumber,
      amountUsd,
      amountVnd,
      bankId,
      bankName,
      accountNumber,
      accountHolderName,
      transferMemo,
      qrImageUrl: `https://img.vietqr.io/image/${bankId}-${accountNumber}-compact2.png?amount=${amountVnd}&addInfo=${encodeURIComponent(transferMemo)}&accountName=${encodeURIComponent(accountHolderName)}`,
      quickPaymentDeepLink: `https://api.vietqr.io/v2/pay?bank=${bankId}&acc=${accountNumber}&amount=${amountVnd}&desc=${encodeURIComponent(transferMemo)}`,
    });
  }

  @Post('webhook')
  @ApiOperation({ summary: 'Confirm payment transaction via webhook' })
  async confirmWebhook(
    @Query('transactionReference') transactionReference: string,
  ) {
    const tx = await this.prisma.paymentTransaction.findUnique({
      where: { transactionReference },
      include: { invoice: true },
    });
    if (!tx) throw new NotFoundException('Không tìm thấy giao dịch thanh toán');

    await this.prisma.paymentTransaction.update({
      where: { id: tx.id },
      data: {
        status: 'SUCCESS',
        paymentGatewayResponse: JSON.stringify({
          paid: true,
          settled_at: Date.now(),
        }),
      },
    });

    if (tx.invoiceId) {
      await this.prisma.invoice.update({
        where: { id: tx.invoiceId },
        data: { status: 'PAID' },
      });
    }

    return ok(
      {
        transactionId: tx.id,
        transactionReference,
        invoiceId: tx.invoiceId,
        amount: Number(tx.amount),
        currency: tx.currency,
        status: 'SUCCESS',
      },
      'Xác nhận thanh toán thành công',
    );
  }

  @Post('vietqr/callback')
  @ApiOperation({ summary: 'Handle VietQR automated bank transfer callback' })
  async vietQrCallback(
    @Body()
    body: {
      transactionReference?: string;
      amount?: number;
      content: string;
      bankName?: string;
    },
  ) {
    const content = (body.content || '').toUpperCase();
    const match = content.match(/INV-\d{4}-\d+/);
    if (!match) {
      throw new BadRequestException(
        `Không nhận diện được mã hóa đơn trong nội dung: ${content}`,
      );
    }

    const invoice = await this.prisma.invoice.findFirst({
      where: { invoiceNumber: match[0], isDeleted: false },
    });
    if (!invoice) {
      throw new NotFoundException(`Không tìm thấy hóa đơn ${match[0]}`);
    }

    const txRef =
      body.transactionReference || `vietqr_${uuidv4().slice(0, 12)}`;
    const tx = await this.prisma.paymentTransaction.create({
      data: {
        userId: invoice.userId,
        invoiceId: invoice.id,
        paymentMethod: 'VIETQR_BANK_TRANSFER',
        amount: invoice.amount,
        currency: 'VND',
        transactionReference: txRef,
        status: 'SUCCESS',
        paymentGatewayResponse: JSON.stringify(body),
      },
    });

    await this.prisma.invoice.update({
      where: { id: invoice.id },
      data: { status: 'PAID' },
    });

    return ok({
      transactionId: tx.id,
      transactionReference: txRef,
      invoiceId: invoice.id,
      amount: Number(invoice.amount),
      currency: 'VND',
      status: 'SUCCESS',
    });
  }
}
