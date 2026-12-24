import { MemberRole, UserRole } from '@prisma/client';
import { AuthUser } from './auth-user';

/**
 * Every grantable action, named `<resource>:<action>`.
 * Organization permissions come from the member's role in the active
 * organization; platform permissions only from the platform ADMIN role.
 */
export const ORG_PERMISSIONS = [
  'org:update',
  'member:read',
  'member:manage',
  'upstream:read',
  'upstream:write',
  'apikey:read',
  'apikey:write',
  'firewall:read',
  'firewall:write',
  'usage:read',
  'ticket:read',
  'ticket:create',
  'ticket:comment',
  // Every ticket of the organization, not only one's own.
  'ticket:manage',
  'billing:calculate',
  'billing:read',
  'billing:manage',
  'webhook:read',
  'webhook:write',
  'alert:write',
  'audit:read',
] as const;

export const PLATFORM_PERMISSIONS = ['ticket:transition', 'platform:admin'] as const;

export type OrgPermission = (typeof ORG_PERMISSIONS)[number];
export type PlatformPermission = (typeof PLATFORM_PERMISSIONS)[number];
export type Permission = OrgPermission | PlatformPermission;

const READ_ONLY: OrgPermission[] = [
  'member:read',
  'upstream:read',
  'apikey:read',
  'firewall:read',
  'usage:read',
  'ticket:read',
  'billing:calculate',
  'billing:read',
  'webhook:read',
];

/** The permission matrix. Change access rules here and nowhere else. */
export const ROLE_PERMISSIONS: Record<MemberRole, readonly OrgPermission[]> = {
  OWNER: ORG_PERMISSIONS,
  ADMIN: ORG_PERMISSIONS,
  DEVELOPER: [
    ...READ_ONLY,
    'upstream:write',
    'apikey:write',
    'webhook:write',
    'alert:write',
    'ticket:create',
    'ticket:comment',
  ],
  SUPPORT: [...READ_ONLY, 'ticket:create', 'ticket:comment'],
  VIEWER: READ_ONLY,
};

export function permissionsFor(user: Pick<AuthUser, 'role' | 'orgRole'>): readonly Permission[] {
  const org = ROLE_PERMISSIONS[user.orgRole] ?? [];
  return user.role === UserRole.ADMIN ? [...org, ...PLATFORM_PERMISSIONS] : org;
}

export function hasPermissions(
  user: Pick<AuthUser, 'role' | 'orgRole'>,
  required: readonly Permission[],
): boolean {
  const granted = permissionsFor(user);
  return required.every((perm) => granted.includes(perm));
}
