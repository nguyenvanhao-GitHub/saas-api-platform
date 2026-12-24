import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserRole } from '@prisma/client';
import { Response } from 'express';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { CurrentUser, Public, RequirePermission, Roles } from '../../../../shared/auth/decorators';
import { ok } from '../../../../shared/http/api-response';
import { PaginationQueryDto } from '../../../../shared/http/pagination.dto';
import { ApiOkEnvelope, ApiOkFile, ApiOkMessage } from '../../../../shared/http/openapi';
import { I18nService } from '../../../../shared/i18n/i18n.service';
import { CatalogService } from '../../application/catalog.service';
import { InvoicesService } from '../../application/invoices.service';
import { PaymentsService } from '../../application/payments.service';
import {
  CalculateQuoteDto,
  CancelInvoiceDto,
  CreateCouponDto,
  ListInvoicesQuery,
  ListPaymentsQuery,
  ListSubscriptionsQuery,
  ResolvePaymentDto,
  SubscribeDto,
  UpsertProductDto,
  ValidateCouponDto,
  VietQrCallbackDto,
} from './dto/billing.dto';
import {
  AdminInvoiceResponse,
  AdminPaymentResponse,
  AdminSubscriptionResponse,
  BillingOptionsResponse,
  CouponCheckResponse,
  CouponResponse,
  DailyUsageResponse,
  InvoiceEstimateResponse,
  InvoiceResponse,
  ProductResponse,
  QuoteResponse,
  SettlementResponse,
  SubscriptionResponse,
  VietQrResponse,
} from './dto/billing.responses';
import { PaymentSignatureGuard } from './guards/payment-signature.guard';
import { t } from '../../../../shared/i18n/translate';

@ApiTags('Billing Engine')
@Controller('billing')
export class BillingEngineController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly i18n: I18nService,
  ) {}

  @Public()
  @Post('quote')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Price quote for FIXED / METERED / TIERED plans, with coupon and VAT' })
  @ApiOkEnvelope(QuoteResponse)
  async quote(@Body() dto: CalculateQuoteDto) {
    return ok(await this.catalog.quote(dto), this.i18n.t('billing.calculated'));
  }
}

@ApiTags('API Products')
@Controller('products')
export class ProductsController {
  constructor(private readonly catalog: CatalogService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Public catalogue of API plans' })
  @ApiOkEnvelope(ProductResponse, { isArray: true })
  async list() {
    return ok(await this.catalog.listProducts());
  }

  @Public()
  @Get(':id')
  @ApiOkEnvelope(ProductResponse)
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return ok(await this.catalog.getProduct(id));
  }

  @Post()
  @ApiBearerAuth()
  @Roles(UserRole.ADMIN)
  @ApiOkEnvelope(ProductResponse, { status: 201 })
  async create(@CurrentUser() user: AuthUser, @Body() dto: UpsertProductDto) {
    return ok(await this.catalog.createProduct(user, dto), t('billing.product_created'));
  }

  @Put(':id')
  @ApiBearerAuth()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Change a plan for later purchases; customers keep their terms' })
  @ApiOkEnvelope(ProductResponse)
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertProductDto,
  ) {
    return ok(await this.catalog.updateProduct(user, id, dto), t('billing.product_updated'));
  }

  @Delete(':id')
  @ApiBearerAuth()
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.catalog.deleteProduct(user, id);
  }
}

@ApiTags('Subscriptions')
@ApiBearerAuth()
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('me')
  @RequirePermission('billing:read')
  @ApiOperation({ summary: 'Plans of the active organization' })
  @ApiOkEnvelope(SubscriptionResponse, { isArray: true })
  async mine(@CurrentUser() user: AuthUser) {
    return ok(await this.catalog.mySubscriptions(user));
  }

  @Get('admin')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Admin: plans of every organization, newest first' })
  @ApiOkEnvelope(AdminSubscriptionResponse, { isPage: true })
  async all(@Query() query: ListSubscriptionsQuery) {
    return ok(await this.catalog.allSubscriptions(query));
  }

  @Post(':productId')
  @RequirePermission('billing:manage')
  @ApiOperation({
    summary: 'Buy a plan, optionally with a coupon. The plan held until now ends',
  })
  @ApiOkEnvelope(SubscriptionResponse, { status: 201 })
  async subscribe(
    @CurrentUser() user: AuthUser,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: SubscribeDto,
  ) {
    const subscription = await this.catalog.subscribe(user, productId, dto.couponCode);
    return ok(subscription, t('billing.subscribed'));
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('billing:manage')
  @ApiOperation({ summary: 'Cancel a plan now; the month is invoiced up to this moment' })
  @ApiOkMessage()
  async cancel(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.catalog.cancelSubscription(user, id);
    return ok(null, t('billing.subscription_cancelled'));
  }
}

@ApiTags('Coupons')
@ApiBearerAuth()
@Controller('coupons')
export class CouponsController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  @Roles(UserRole.ADMIN)
  @ApiOkEnvelope(CouponResponse, { isArray: true })
  async list() {
    return ok(await this.catalog.listCoupons());
  }

  @Post('validate')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOkEnvelope(CouponCheckResponse)
  async validate(@Body() dto: ValidateCouponDto) {
    return ok(await this.catalog.validateCoupon(dto));
  }

  @Post()
  @Roles(UserRole.ADMIN)
  @ApiOkEnvelope(CouponResponse, { status: 201 })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateCouponDto) {
    return ok(await this.catalog.createCoupon(user, dto), t('billing.coupon_created'));
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.catalog.deleteCoupon(user, id);
  }
}

@ApiTags('Invoices')
@ApiBearerAuth()
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get('usage/daily')
  @RequirePermission('billing:read')
  @ApiOkEnvelope(DailyUsageResponse, { isArray: true })
  async daily(@CurrentUser() user: AuthUser) {
    return ok(await this.invoices.dailyUsage(user));
  }

  @Get('estimate')
  @RequirePermission('billing:read')
  @ApiOperation({ summary: 'The invoice of the running month so far' })
  @ApiOkEnvelope(InvoiceEstimateResponse)
  async estimate(@CurrentUser() user: AuthUser) {
    return ok(await this.invoices.estimate(user));
  }

  @Post('generate')
  @RequirePermission('billing:manage')
  @ApiOperation({
    summary: "Invoice the organization's plans and gateway usage for the last closed month",
  })
  @ApiOkEnvelope(InvoiceResponse, { status: 201 })
  async generate(@CurrentUser() user: AuthUser) {
    return ok(await this.invoices.generateFromUsage(user), t('billing.invoice_issued'));
  }

  @Get('me')
  @RequirePermission('billing:read')
  @ApiOperation({ summary: 'Invoices of the active organization, newest first' })
  @ApiOkEnvelope(InvoiceResponse, { isPage: true })
  async mine(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return ok(await this.invoices.mine(user, query));
  }

  @Get('admin')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Admin: invoices of every organization, newest first' })
  @ApiOkEnvelope(AdminInvoiceResponse, { isPage: true })
  async all(@Query() query: ListInvoicesQuery) {
    return ok(await this.invoices.all(query));
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Admin: withdraw an unpaid invoice, with the reason' })
  @ApiOkEnvelope(AdminInvoiceResponse)
  async cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelInvoiceDto,
  ) {
    return ok(await this.invoices.cancel(user, id, dto.reason), t('billing.invoice_cancelled'));
  }

  @Get('export/csv')
  @RequirePermission('billing:read')
  @ApiOperation({ summary: 'Every invoice of the active organization as a CSV file' })
  @ApiOkFile('text/csv')
  async exportCsv(@CurrentUser() user: AuthUser, @Res({ passthrough: true }) res: Response) {
    res.set({
      'Content-Type': 'text/csv; charset=UTF-8',
      'Content-Disposition': 'attachment; filename="invoices.csv"',
    });
    return new StreamableFile(await this.invoices.exportCsv(user));
  }

  @Get(':id/pdf')
  @RequirePermission('billing:read')
  @ApiOperation({ summary: 'One invoice as a PDF file' })
  @ApiOkFile('application/pdf')
  async pdf(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { fileName, buffer } = await this.invoices.renderPdf(user, id);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${fileName}"`,
    });
    return new StreamableFile(buffer);
  }
}

@ApiTags('Payments (VietQR)')
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly invoices: InvoicesService,
  ) {}

  @Get('options')
  @ApiBearerAuth()
  @RequirePermission('billing:read')
  @ApiOperation({ summary: 'How invoices are issued and paid on this installation' })
  @ApiOkEnvelope(BillingOptionsResponse)
  options() {
    const { canIssue, issuesMonthly: automatic } = this.invoices;
    return ok({ ...this.payments.options, canIssue, automatic });
  }

  @Get('admin')
  @ApiBearerAuth()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Admin: bank transfers, by default those that need a decision' })
  @ApiOkEnvelope(AdminPaymentResponse, { isPage: true })
  async review(@Query() query: ListPaymentsQuery) {
    return ok(await this.payments.review(query));
  }

  @Post('admin/:id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Admin: count a transfer towards an invoice, or record its refund' })
  @ApiOkEnvelope(AdminPaymentResponse)
  async resolve(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolvePaymentDto,
  ) {
    return ok(await this.payments.resolve(user, id, dto), t('billing.payment_saved'));
  }

  @Get('vietqr/:invoiceId')
  @ApiBearerAuth()
  @RequirePermission('billing:read')
  @ApiOkEnvelope(VietQrResponse)
  async vietQr(
    @CurrentUser() user: AuthUser,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ) {
    return ok(await this.payments.vietQrInfo(user, invoiceId));
  }

  @Public()
  @Post('vietqr/callback')
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'X-Signature', description: 'hex HMAC-SHA256 of the raw body' })
  @ApiOperation({ summary: 'Bank transfer webhook (HMAC-signed, idempotent)' })
  @UseGuards(PaymentSignatureGuard)
  @ApiOkEnvelope(SettlementResponse)
  async callback(@Body() dto: VietQrCallbackDto) {
    return ok(await this.payments.settleVerifiedCallback(dto));
  }

  @Post('sandbox/vietqr/:invoiceId/simulate')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @RequirePermission('billing:manage')
  @ApiOperation({ summary: 'Sandbox only: simulate the customer completing the transfer' })
  @ApiOkEnvelope(SettlementResponse)
  async simulate(
    @CurrentUser() user: AuthUser,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ) {
    return ok(await this.payments.simulateTransfer(user, invoiceId), t('billing.sandbox_paid'));
  }
}
