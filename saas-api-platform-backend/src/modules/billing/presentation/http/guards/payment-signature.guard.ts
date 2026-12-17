import {
  CanActivate,
  ExecutionContext,
  Injectable,
  RawBodyRequest,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { VietQrRules } from '../../../domain/vietqr.rules';
import { t } from '../../../../../shared/i18n/translate';

/**
 * Verifies the HMAC signature of a payment webhook before anything else runs.
 * As a guard it executes ahead of the validation pipe, so unsigned requests
 * learn nothing about the expected payload shape.
 */
@Injectable()
export class PaymentSignatureGuard implements CanActivate {
  private readonly secret: string;

  constructor(config: ConfigService) {
    this.secret = config.getOrThrow<string>('PAYMENT_WEBHOOK_SECRET');
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RawBodyRequest<Request>>();
    const signature = req.header('x-signature');
    if (!req.rawBody || !VietQrRules.verifySignature(req.rawBody, signature, this.secret)) {
      throw new UnauthorizedException(t('billing.signature_invalid'));
    }
    return true;
  }
}
