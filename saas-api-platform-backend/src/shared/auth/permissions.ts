import { UserRole } from '@prisma/client';

/**
 * Every action that can be granted. Naming: `<resource>:<action>`.
 * Adding a permission here is the single place to make it grantable.
 */
export const PERMISSIONS = [
  'ticket:read',
  'ticket:create',
  'ticket:comment',
  'ticket:transition',
  'billing:calculate',
  'gateway:execute',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  ADMIN: PERMISSIONS,
  USER: ['ticket:read', 'ticket:create', 'ticket:comment', 'billing:calculate', 'gateway:execute'],
};

export function permissionsForRole(role: UserRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}

export function hasPermissions(role: UserRole, required: readonly Permission[]): boolean {
  const granted = permissionsForRole(role);
  return required.every((perm) => granted.includes(perm));
}
