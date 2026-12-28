import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'crypto';
import { OAuthFailure, OAuthProvider, OAuthRefused } from '../domain/oauth';
import { OAuthClients } from '../infrastructure/oauth-clients';
import { AuthService, IssuedSession } from './auth.service';

const random = () => randomBytes(32).toString('base64url');

/**
 * Sign-in with GitHub or Google: authorization code flow with PKCE. `begin` gives the browser
 * a secret in a cookie, and `complete` accepts only the browser that has it, so nobody can be
 * signed in to somebody else's account with a prepared link.
 */
@Injectable()
export class OAuthService {
  private readonly logger = new Logger(OAuthService.name);

  constructor(
    private readonly clients: OAuthClients,
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  providers(): OAuthProvider[] {
    return this.clients.enabled();
  }

  /** Where to send the browser and what it must bring back; null when the provider is off. */
  begin(provider: OAuthProvider): { url: string; secret: string } | null {
    const state = random();
    const verifier = random();
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const url = this.clients.authorizeUrl(provider, state, challenge);
    return url ? { url, secret: [provider, state, verifier].join('.') } : null;
  }

  /** The session, or why there is none. Never throws: a browser is waiting for a page. */
  async complete(
    provider: OAuthProvider,
    answer: { code?: unknown; state?: unknown; error?: unknown },
    secret: string | undefined,
  ): Promise<IssuedSession | OAuthFailure> {
    const [startedWith, state, verifier] = (secret ?? '').split('.');
    if (!verifier || startedWith !== provider || answer.state !== state) return 'failed';
    if (answer.error === 'access_denied') return 'cancelled';
    if (typeof answer.code !== 'string') return 'failed';
    try {
      const profile = await this.clients.profile(provider, answer.code, verifier);
      return await this.auth.loginWithProvider(profile);
    } catch (error) {
      if (error instanceof OAuthRefused) return error.reason;
      this.logger.warn(`Sign-in with ${provider} failed: ${(error as Error).message}`);
      return 'failed';
    }
  }

  /** The login page of the console. With a session it goes on to the page the user asked for. */
  loginPage(failure?: OAuthFailure): string {
    const page = `${this.config.get('OAUTH_CONSOLE_URL')}/login`;
    return failure ? `${page}?oauth=${failure}` : page;
  }
}
