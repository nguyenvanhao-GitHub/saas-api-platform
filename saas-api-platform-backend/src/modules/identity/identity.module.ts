import { GmailDelivery } from './infrastructure/gmail-delivery';
import { NotificationMailer } from './infrastructure/notification-mailer';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { EmailActions } from './application/email-actions.service';
import { LoginAttempts } from './application/login-attempts.service';
import { AuthService } from './application/auth.service';
import { OrganizationsService } from './application/organizations.service';
import { UsersService } from './application/users.service';
import { RefreshTokenStore } from './infrastructure/refresh-token.store';
import { AuthController } from './presentation/http/auth.controller';
import {
  AdminOrganizationsController,
  OrganizationsController,
  TeamsController,
} from './presentation/http/organizations.controller';
import { UsersController } from './presentation/http/users.controller';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }),
    }),
  ],
  controllers: [
    AuthController,
    UsersController,
    OrganizationsController,
    TeamsController,
    AdminOrganizationsController,
  ],
  providers: [
    GmailDelivery,
    NotificationMailer,
    EmailActions,
    LoginAttempts,
    AuthService,
    UsersService,
    OrganizationsService,
    RefreshTokenStore,
  ],
})
export class IdentityModule {}
