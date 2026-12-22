import { MemberRole, UserRole } from '@prisma/client';

/**
 * Identity attached to `request.user` after the JWT strategy validates an
 * access token. `orgId`/`orgRole` describe the organization the user is
 * currently working in; every tenant-scoped query filters on `orgId`.
 */
export interface AuthUser {
  userId: string;
  verificationRequired?: boolean;
  email: string;
  /** Platform-level role. ADMIN operates the platform itself. */
  role: UserRole;
  orgId: string;
  orgRole: MemberRole;
}
