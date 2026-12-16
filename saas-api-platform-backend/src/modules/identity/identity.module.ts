import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthService } from './application/auth.service';
import { TeamsService } from './application/teams.service';
import { UsersService } from './application/users.service';
import { AuthController } from './presentation/http/auth.controller';
import { TeamsController } from './presentation/http/teams.controller';
import { UsersController } from './presentation/http/users.controller';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
      }),
    }),
  ],
  controllers: [AuthController, UsersController, TeamsController],
  providers: [AuthService, UsersService, TeamsService],
})
export class IdentityModule {}
