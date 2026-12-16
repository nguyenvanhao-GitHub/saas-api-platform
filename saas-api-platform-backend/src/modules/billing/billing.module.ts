import { Module } from '@nestjs/common';
import { CatalogService } from './application/catalog.service';
import { InvoicesService } from './application/invoices.service';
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
  controllers: [
    BillingEngineController,
    ProductsController,
    SubscriptionsController,
    CouponsController,
    InvoicesController,
    PaymentsController,
  ],
  providers: [CatalogService, InvoicesService, PaymentsService],
})
export class BillingModule {}
