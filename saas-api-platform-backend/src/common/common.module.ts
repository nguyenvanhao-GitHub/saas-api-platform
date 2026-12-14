import { Global, Module } from '@nestjs/common';
import { PermissionsGuard } from './auth/permissions.guard';
import { I18nService } from './i18n/i18n.service';

@Global()
@Module({
  providers: [I18nService, PermissionsGuard],
  exports: [I18nService, PermissionsGuard],
})
export class CommonModule {}
