import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { ExtractJwt } from 'passport-jwt';
import { Public } from '../../../../shared/auth/decorators';
import { ok } from '../../../../shared/http/api-response';
import { AuthService } from '../../application/auth.service';
import { LoginDto, RefreshTokenDto, RegisterDto } from './dto/auth.dto';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Register a new developer account' })
  async register(@Body() dto: RegisterDto) {
    return ok(await this.auth.register(dto), 'Đăng ký tài khoản thành công');
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Authenticate and obtain access & refresh tokens' })
  async login(@Body() dto: LoginDto) {
    return ok(await this.auth.login(dto), 'Đăng nhập thành công');
  }

  @Public()
  @Post('refresh-token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Exchange a refresh token for a new token pair' })
  async refresh(@Body() dto: RefreshTokenDto) {
    return ok(await this.auth.refresh(dto.refreshToken), 'Làm mới token thành công');
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke the current access token' })
  async logout(@Req() req: Request) {
    await this.auth.logout(ExtractJwt.fromAuthHeaderAsBearerToken()(req) ?? undefined);
    return ok(null, 'Đăng xuất thành công');
  }
}
