import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { JwtStrategy } from '../../core/auth/jwt.strategy';
import { ApiKeyController, AuthController } from './auth.controller';
import { AuthService } from './auth.service';

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>(
          'JWT_SECRET',
          'saas-api-platform-dev-super-secret-jwt-key-2026',
        ),
        signOptions: {
          expiresIn: Number(config.get<string>('JWT_TTL_SECONDS', '86400')),
        },
      }),
    }),
  ],
  controllers: [AuthController, ApiKeyController],
  providers: [AuthService, JwtStrategy],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
