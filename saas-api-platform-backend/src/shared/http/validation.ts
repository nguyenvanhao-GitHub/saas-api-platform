import { ArgumentMetadata, BadRequestException, Injectable, ValidationPipe } from '@nestjs/common';
import { ValidateIf } from 'class-validator';
import { t } from '../i18n/translate';

/**
 * May be left out, but `null` is not a way to leave it out: IsOptional() lets null
 * through to columns that cannot hold it. Use IsOptional() where null means "clear it".
 */
export const Optional = () => ValidateIf((_object, value) => value !== undefined);

/** PostgreSQL cannot store this character in a text, however the text got here. */
function hasNul(value: unknown): boolean {
  if (typeof value === 'string') return value.includes('\0');
  if (typeof value !== 'object' || value === null) return false;
  return Object.values(value).some(hasNul);
}

/** The validation every request passes, in the app and in the e2e tests. */
@Injectable()
export class AppValidationPipe extends ValidationPipe {
  constructor() {
    super({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  }

  async transform(value: unknown, metadata: ArgumentMetadata) {
    if (metadata.type !== 'custom' && hasNul(value))
      throw new BadRequestException(t('error.validation'));
    return super.transform(value, metadata);
  }
}
