import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { I18nService } from '../../../../common/i18n/i18n.service';
import { ok } from '../../../../core/http/api-response';
import { PrismaService } from '../../../../core/prisma/prisma.service';
import { PlanType, PricingRules } from '../../domain/pricing.rules';

export class CalculateQuoteRequest {
  @ApiProperty({ enum: ['FIXED', 'METERED', 'TIERED'], default: 'TIERED' })
  @IsIn(['FIXED', 'METERED', 'TIERED'])
  planType: PlanType;

  @ApiProperty({ example: 49 })
  @IsNumber()
  @Min(0)
  basePriceUsd: number;

  @ApiProperty({ example: 15000 })
  @IsNumber()
  @Min(0)
  requestsUsed: number;

  @ApiPropertyOptional({ example: 'WELCOME50' })
  @IsOptional()
  @IsString()
  couponCode?: string;
}

@ApiTags('Billing Engine (Clean Architecture)')
@Controller('billing')
export class BillingEngineController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly i18n: I18nService,
  ) {}

  @Post('quote')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Calculate tiered/metered API billing quote with coupon, VAT & VND',
  })
  async calculateQuote(@Body() dto: CalculateQuoteRequest) {
    let couponDiscountType: 'PERCENTAGE' | 'FIXED_AMOUNT' | undefined;
    let couponDiscountValue: number | undefined;

    if (dto.couponCode) {
      const coupon = await this.prisma.coupon
        .findFirst({
          where: {
            code: dto.couponCode.trim().toUpperCase(),
            status: 'ACTIVE',
            isDeleted: false,
          },
        })
        .catch(() => null);
      if (coupon) {
        couponDiscountType = coupon.discountType as
          | 'PERCENTAGE'
          | 'FIXED_AMOUNT';
        couponDiscountValue = Number(coupon.discountValue);
      }
    }

    const quote = PricingRules.calculate({
      planType: dto.planType,
      basePriceUsd: dto.basePriceUsd,
      requestsUsed: dto.requestsUsed,
      couponDiscountType,
      couponDiscountValue,
    });

    return ok(quote, this.i18n.t('billing.calculated'));
  }
}
