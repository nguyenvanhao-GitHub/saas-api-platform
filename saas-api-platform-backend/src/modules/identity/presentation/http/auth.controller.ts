import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CookieOptions, Request, Response } from 'express';
import { ExtractJwt } from 'passport-jwt';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { CurrentUser, Public } from '../../../../shared/auth/decorators';
import { permissionsFor } from '../../../../shared/auth/permissions';
import { ok } from '../../../../shared/http/api-response';
import { AuthService, IssuedSession } from '../../application/auth.service';
import { EmailActions } from '../../application/email-actions.service';
import {
  ActionTokenDto,
  ChangePasswordDto,
  LoginDto,
  RecoveryDto,
  RegisterDto,
  ResetDto,
} from './dto/auth.dto';
import { SwitchOrganizationDto } from './dto/organization.dto';
import { ApiOkEnvelope, ApiOkMessage } from '../../../../shared/http/openapi';
import {
  AuthSessionResponse,
  OrganizationSummaryResponse,
  SessionClaimsResponse,
} from './dto/auth.responses';
import { t } from '../../../../shared/i18n/translate';

export const REFRESH_COOKIE = 'refresh_token';

/**
 * The refresh token lives only in an httpOnly cookie scoped to /api/v1/auth:
 * JavaScript (and therefore an XSS payload) can never read it, and the
 * browser only sends it to the endpoints that need it.
 */
export const refreshCookieOptions = (config: ConfigService): CookieOptions => ({
  httpOnly: true,
  secure: config.get('NODE_ENV') === 'production',
  sameSite: 'strict',
  path: '/api/v1/auth',
});

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  private readonly cookieOptions: CookieOptions;

  constructor(
    private readonly auth: AuthService,
    private readonly actions: EmailActions,
    config: ConfigService,
  ) {
    this.cookieOptions = refreshCookieOptions(config);
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(204)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary: 'Send a password reset link by email',
    description: 'Also answers 204 when no account has this address; no email is sent then.',
  })
  async forgot(@Body() dto: RecoveryDto) {
    await this.actions.request(dto.email, 'RESET');
  }
  @Public()
  @Post('reset-password')
  @HttpCode(204)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Set a new password with the emailed token; every session ends' })
  async reset(@Body() dto: ResetDto) {
    await this.actions.consume(dto.token, 'RESET', undefined, dto.password);
  }
  @Post('request-verification')
  @HttpCode(204)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Send a link to verify the email address of the current user' })
  async requestVerification(@CurrentUser() user: AuthUser) {
    await this.actions.request(user.email, 'VERIFY');
  }
  @Post('verify-email')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify the email address with the emailed token' })
  async verify(@CurrentUser() user: AuthUser, @Body() dto: ActionTokenDto) {
    await this.actions.consume(dto.token, 'VERIFY', user.userId);
  }
  @Post('accept-invitation')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Join the organization an invitation is for' })
  @ApiOkEnvelope(OrganizationSummaryResponse)
  async accept(@CurrentUser() user: AuthUser, @Body() dto: ActionTokenDto) {
    return ok(await this.actions.acceptInvitation(dto.token, user.userId));
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Change the password; every other session is signed out' })
  @ApiOkEnvelope(AuthSessionResponse)
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.auth.changePassword(user, dto, this.cookie(req));
    return ok(this.respond(res, session), t('user.password_changed'));
  }

  @Public()
  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Create an account and a personal organization' })
  @ApiOkEnvelope(AuthSessionResponse, { status: 201 })
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response) {
    return ok(this.respond(res, await this.auth.register(dto)), t('auth.registered'));
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Log in; the refresh token is set as an httpOnly cookie' })
  @ApiOkEnvelope(AuthSessionResponse)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    return ok(this.respond(res, await this.auth.login(dto)), t('auth.logged_in'));
  }

  @Public()
  @Post('refresh-token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Rotate the refresh cookie and get a new access token',
    description:
      '204 when the request carries no refresh cookie (nobody is signed in), ' +
      '401 when the cookie is invalid, expired or replayed.',
  })
  @ApiOkEnvelope(AuthSessionResponse)
  @ApiNoContentResponse({ description: 'Nobody is signed in' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    // A first visit has no session to restore; that is not an error.
    if (!this.cookie(req)) {
      res.status(HttpStatus.NO_CONTENT);
      return;
    }
    try {
      return ok(this.respond(res, await this.auth.refresh(this.cookie(req))));
    } catch (error) {
      res.clearCookie(REFRESH_COOKIE, this.cookieOptions);
      throw error;
    }
  }

  @Post('switch-organization')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Continue the session inside another organization' })
  @ApiOkEnvelope(AuthSessionResponse)
  async switchOrganization(
    @CurrentUser() user: AuthUser,
    @Body() dto: SwitchOrganizationDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.auth.switchOrganization(
      user.userId,
      dto.organizationId,
      this.cookie(req),
    );
    return ok(this.respond(res, session), t('auth.switched_org'));
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Claims of the current access token and its permissions' })
  @ApiOkEnvelope(SessionClaimsResponse)
  me(@CurrentUser() user: AuthUser) {
    return ok({ ...user, permissions: permissionsFor(user) });
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke the access token and the refresh token family' })
  @ApiOkMessage()
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(
      ExtractJwt.fromAuthHeaderAsBearerToken()(req) ?? undefined,
      this.cookie(req),
    );
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions);
    return ok(null, t('auth.logged_out'));
  }

  private cookie(req: Request): string | undefined {
    return (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE];
  }

  private respond(res: Response, session: IssuedSession) {
    if (session.refreshToken) {
      res.cookie(REFRESH_COOKIE, session.refreshToken, {
        ...this.cookieOptions,
        maxAge: this.auth.refreshCookieMaxAgeMs,
      });
    }
    return session.view;
  }
}
