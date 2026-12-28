import { ApiProperty } from '@nestjs/swagger';
import { MemberRole, UserRole } from '@prisma/client';
import { OAUTH_PROVIDERS, OAuthProvider } from '../../../domain/oauth';

/** The organization the session acts in, with the member's role there. */
export class OrganizationSummaryResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Acme' })
  name!: string;

  @ApiProperty({ example: 'acme' })
  slug!: string;

  @ApiProperty({ enum: MemberRole })
  role!: MemberRole;

  @ApiProperty({ description: 'An administrator stopped the API traffic of the organization' })
  suspended!: boolean;
}

/** Returned by register, login, refresh and switch-organization. The refresh token is a cookie. */
export class AuthSessionResponse {
  @ApiProperty() verificationRequired!: boolean;
  @ApiProperty()
  accessToken!: string;

  @ApiProperty({ example: 900, description: 'Seconds until the access token expires' })
  expiresIn!: number;

  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty()
  fullName!: string;

  @ApiProperty({ enum: UserRole, description: 'Platform role (ADMIN runs the platform)' })
  role!: UserRole;

  @ApiProperty({ type: OrganizationSummaryResponse })
  organization!: OrganizationSummaryResponse;

  @ApiProperty({ type: [String], example: ['apikey:read', 'usage:read'] })
  permissions!: string[];
}

/** The browser opens `/auth/oauth/{provider}` to sign in with one of them. */
export class OAuthProvidersResponse {
  @ApiProperty({ enum: OAUTH_PROVIDERS, isArray: true, example: ['github'] })
  providers!: OAuthProvider[];
}

/** Who the access token belongs to, where it is used and what it allows. */
export class SessionClaimsResponse {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({ example: 'dev@acme.test' })
  email!: string;

  @ApiProperty({ enum: UserRole, description: 'Platform role (ADMIN runs the platform)' })
  role!: UserRole;

  @ApiProperty({ format: 'uuid', description: 'The organization the session acts in' })
  orgId!: string;

  @ApiProperty({ enum: MemberRole, description: 'Role in that organization' })
  orgRole!: MemberRole;

  @ApiProperty({ description: 'Most changes are refused until the email address is verified' })
  verificationRequired!: boolean;

  @ApiProperty({ type: [String], example: ['apikey:read', 'usage:read'] })
  permissions!: string[];
}
