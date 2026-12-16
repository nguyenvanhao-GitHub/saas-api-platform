import { Global, Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { AuditService } from './audit/audit.service';
import { JwtStrategy } from './auth/jwt.strategy';
import { I18nService } from './i18n/i18n.service';
import { PrismaService } from './prisma/prisma.service';
import { RealtimeGateway } from './realtime/realtime.gateway';
import { RedisService } from './redis/redis.service';

/**
 * Cross-cutting infrastructure available to every feature module.
 * Feature modules never import each other's internals; they depend on this
 * module and on the public providers another module chooses to export.
 */
@Global()
@Module({
  imports: [PassportModule],
  providers: [PrismaService, RedisService, RealtimeGateway, I18nService, AuditService, JwtStrategy],
  exports: [PrismaService, RedisService, RealtimeGateway, I18nService, AuditService],
})
export class SharedModule {}
