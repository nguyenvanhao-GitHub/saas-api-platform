import { Schemas } from '../api';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'LOCKED';
  createdAt: string;
  updatedAt: string;
}

export type MemberRole = Schemas['OrganizationSummaryResponse']['role'];

/** An organization in the switcher; `current` marks the one the session acts in. */
export type OrganizationSummary = Schemas['OrganizationSummaryResponse'] & { current?: boolean };

/** Response of login / register / refresh / switch-organization. */
export type AuthSession = Schemas['AuthSessionResponse'];

export interface TeamMember {
  id: string;
  organizationId: string;
  userId?: string | null;
  invitedEmail: string;
  role: MemberRole;
  status: 'ACTIVE' | 'PENDING' | 'REVOKED';
  createdAt: string;
  /** Present once the invite has been accepted by a registered user. */
  user?: { id: string; email: string; fullName: string } | null;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  createdAt: string;
  members: TeamMember[];
}

export type TeamInviteDto = Schemas['InviteMemberDto'];
