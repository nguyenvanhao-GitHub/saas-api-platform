import { Controller, Get, Param, ParseEnumPipe, Query, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CookieOptions, Request, Response } from 'express';
import { Public } from '../../../../shared/auth/decorators';
import { ok } from '../../../../shared/http/api-response';
import { ApiOkEnvelope } from '../../../../shared/http/openapi';
import { AuthService } from '../../application/auth.service';
import { OAuthService } from '../../application/oauth.service';
import { OAUTH_PROVIDERS, OAuthProvider } from '../../domain/oauth';
import { REFRESH_COOKIE, refreshCookieOptions } from './auth.controller';
import { OAuthProvidersResponse } from './dto/auth.responses';

const STATE_COOKIE = 'oauth_state';
const STATE_MINUTES = 10;
const KnownProvider = new ParseEnumPipe(Object.fromEntries(OAUTH_PROVIDERS.map((p) => [p, p])));

/** The browser itself opens the two pages below; they answer with redirects, never with JSON. */
@ApiTags('Authentication')
@Controller('auth/oauth')
export class OAuthController {
  private readonly stateCookie: CookieOptions;
  private readonly refreshCookie: CookieOptions;

  constructor(
    private readonly oauth: OAuthService,
    private readonly auth: AuthService,
    config: ConfigService,
  ) {
    this.refreshCookie = refreshCookieOptions(config);
    // "strict" would hold it back when the provider sends the browser here again.
    this.stateCookie = { ...this.refreshCookie, sameSite: 'lax', path: '/api/v1/auth/oauth' };
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'Other accounts people can sign in with on this installation' })
  @ApiOkEnvelope(OAuthProvidersResponse)
  providers() {
    return ok({ providers: this.oauth.providers() });
  }

  @Public()
  @Get(':provider')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiExcludeEndpoint()
  begin(@Param('provider', KnownProvider) provider: OAuthProvider, @Res() res: Response) {
    const start = this.oauth.begin(provider);
    if (!start) return res.redirect(this.oauth.loginPage('failed'));
    res.cookie(STATE_COOKIE, start.secret, {
      ...this.stateCookie,
      maxAge: STATE_MINUTES * 60_000,
    });
    res.redirect(start.url);
  }

  @Public()
  @Get(':provider/callback')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiExcludeEndpoint()
  async callback(
    @Param('provider', KnownProvider) provider: OAuthProvider,
    @Query() query: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const secret = (req.cookies as Record<string, string> | undefined)?.[STATE_COOKIE];
    res.clearCookie(STATE_COOKIE, this.stateCookie);
    const result = await this.oauth.complete(provider, query, secret);
    if (typeof result === 'string') return res.redirect(this.oauth.loginPage(result));
    res.cookie(REFRESH_COOKIE, result.refreshToken, {
      ...this.refreshCookie,
      maxAge: this.auth.refreshCookieMaxAgeMs,
    });
    res.redirect(this.oauth.loginPage());
  }
}
