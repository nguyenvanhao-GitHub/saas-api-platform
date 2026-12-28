export const OAUTH_PROVIDERS = ['github', 'google'] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

/** Who the provider says is signing in. */
export interface ExternalProfile {
  provider: OAuthProvider;
  /** Never changes, unlike the email address and the user name. */
  providerId: string;
  /** An address the provider has verified; null when it knows none. */
  email: string | null;
  fullName: string;
}

/** Why a sign-in ended without a session. The console has a text for each. */
export type OAuthFailure = 'cancelled' | 'failed' | 'email' | 'unverified' | 'locked' | 'admin';

export class OAuthRefused extends Error {
  constructor(readonly reason: OAuthFailure) {
    super(`Sign-in refused: ${reason}`);
  }
}
