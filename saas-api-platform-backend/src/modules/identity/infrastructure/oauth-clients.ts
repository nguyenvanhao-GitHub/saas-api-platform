import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ExternalProfile, OAUTH_PROVIDERS, OAuthProvider } from '../domain/oauth';

const TIMEOUT_MS = 10_000;

interface Client {
  id: string;
  secret: string;
}

interface Endpoints {
  authorize: string;
  token: string;
  scope: string;
  profile: (accessToken: string) => Promise<Omit<ExternalProfile, 'provider'>>;
}

async function json<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { Accept: 'application/json', 'User-Agent': 'oauth-sign-in', ...init.headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // The body may repeat the code or the token, so it stays out of the message.
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return (await res.json()) as T;
}

const bearer = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });

const ENDPOINTS: Record<OAuthProvider, Endpoints> = {
  github: {
    authorize: 'https://github.com/login/oauth/authorize',
    token: 'https://github.com/login/oauth/access_token',
    scope: 'user:email',
    async profile(token) {
      const [user, emails] = await Promise.all([
        json<{ id: number; login: string; name: string | null }>(
          'https://api.github.com/user',
          bearer(token),
        ),
        json<{ email: string; primary: boolean; verified: boolean }[]>(
          'https://api.github.com/user/emails',
          bearer(token),
        ),
      ]);
      return {
        providerId: String(user.id),
        email: emails.find((entry) => entry.primary && entry.verified)?.email ?? null,
        fullName: user.name || user.login,
      };
    },
  },
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    scope: 'openid email profile',
    async profile(token) {
      const user = await json<{
        sub: string;
        email?: string;
        email_verified?: boolean;
        name?: string;
      }>('https://openidconnect.googleapis.com/v1/userinfo', bearer(token));
      return {
        providerId: user.sub,
        email: user.email_verified === true && user.email ? user.email : null,
        fullName: user.name || (user.email ?? '').split('@')[0],
      };
    },
  },
};

/** Talks to GitHub and Google. A provider is on once its client id and secret are set. */
@Injectable()
export class OAuthClients {
  constructor(private readonly config: ConfigService) {}

  enabled(): OAuthProvider[] {
    return OAUTH_PROVIDERS.filter((provider) => this.client(provider));
  }

  /** The page of the provider where the visitor agrees; null when it is not set up. */
  authorizeUrl(provider: OAuthProvider, state: string, challenge: string): string | null {
    const client = this.client(provider);
    if (!client) return null;
    const { authorize, scope } = ENDPOINTS[provider];
    const query = new URLSearchParams({
      client_id: client.id,
      redirect_uri: this.callbackUrl(provider),
      response_type: 'code',
      scope,
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    });
    return `${authorize}?${query}`;
  }

  /** Exchanges the code of the callback for the profile. The access token is not kept. */
  async profile(provider: OAuthProvider, code: string, verifier: string): Promise<ExternalProfile> {
    const client = this.client(provider);
    if (!client) throw new Error(`${provider} is not configured`);
    const { token, profile } = ENDPOINTS[provider];
    const answer = await json<{ access_token?: string; error?: string }>(token, {
      method: 'POST',
      body: new URLSearchParams({
        client_id: client.id,
        client_secret: client.secret,
        redirect_uri: this.callbackUrl(provider),
        grant_type: 'authorization_code',
        code,
        code_verifier: verifier,
      }),
    });
    // GitHub answers 200 with an error for a code that is wrong or was used before.
    if (!answer.access_token) throw new Error(`${provider} refused the code: ${answer.error}`);
    return { provider, ...(await profile(answer.access_token)) };
  }

  private callbackUrl(provider: OAuthProvider): string {
    return `${this.config.get('OAUTH_API_URL')}/api/v1/auth/oauth/${provider}/callback`;
  }

  private client(provider: OAuthProvider): Client | null {
    const name = provider.toUpperCase();
    const id = this.config.get<string>(`${name}_CLIENT_ID`);
    const secret = this.config.get<string>(`${name}_CLIENT_SECRET`);
    return id && secret ? { id, secret } : null;
  }
}
