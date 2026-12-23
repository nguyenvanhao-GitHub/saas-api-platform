import { Module } from '@nestjs/common';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { CatalogService } from './application/catalog.service';
import { InvoicesService } from './application/invoices.service';
import { MonthlyInvoicer } from './application/monthly-invoicer';
import { PaymentsService } from './application/payments.service';
import {
  BillingEngineController,
  CouponsController,
  InvoicesController,
  PaymentsController,
  ProductsController,
  SubscriptionsController,
} from './presentation/http/billing.controllers';

@Module({
  imports: [WebhooksModule],
  controllers: [
    BillingEngineController,
    ProductsController,
    SubscriptionsController,
    CouponsController,
    InvoicesController,
    PaymentsController,
  ],
  providers: [CatalogService, InvoicesService, MonthlyInvoicer, PaymentsService],
})
export class BillingModule {}
