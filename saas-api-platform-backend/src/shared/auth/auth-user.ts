import { UserRole } from '@prisma/client';

/**
 * Identity attached to `request.user` after the JWT strategy validates an
 * access token. Kept deliberately small: anything else is loaded on demand.
 */
export interface AuthUser {
  userId: string;
  email: string;
  role: UserRole;
}
