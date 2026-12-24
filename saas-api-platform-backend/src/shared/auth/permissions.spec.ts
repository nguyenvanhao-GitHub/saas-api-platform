import { MemberRole, UserRole } from '@prisma/client';
import { hasPermissions, permissionsFor } from './permissions';

const member = (orgRole: MemberRole, role: UserRole = UserRole.USER) => ({ role, orgRole });

describe('permission matrix', () => {
  it('lets a viewer read but not change anything', () => {
    const viewer = member(MemberRole.VIEWER);
    expect(hasPermissions(viewer, ['upstream:read', 'apikey:read'])).toBe(true);
    expect(hasPermissions(viewer, ['apikey:write'])).toBe(false);
    expect(hasPermissions(viewer, ['ticket:create'])).toBe(false);
  });

  it('lets a developer manage APIs and keys but not members', () => {
    const dev = member(MemberRole.DEVELOPER);
    expect(hasPermissions(dev, ['upstream:write', 'apikey:write'])).toBe(true);
    expect(hasPermissions(dev, ['member:manage'])).toBe(false);
    expect(hasPermissions(dev, ['firewall:write'])).toBe(false);
  });

  it('lets every member see billing, but only owners and admins pay or subscribe', () => {
    for (const role of Object.values(MemberRole)) {
      expect(hasPermissions(member(role), ['billing:read', 'webhook:read'])).toBe(true);
    }
    expect(hasPermissions(member(MemberRole.OWNER), ['billing:manage'])).toBe(true);
    expect(hasPermissions(member(MemberRole.ADMIN), ['billing:manage'])).toBe(true);
    expect(hasPermissions(member(MemberRole.DEVELOPER), ['billing:manage'])).toBe(false);
    expect(hasPermissions(member(MemberRole.VIEWER), ['webhook:write', 'alert:write'])).toBe(false);
    expect(hasPermissions(member(MemberRole.DEVELOPER), ['webhook:write', 'alert:write'])).toBe(
      true,
    );
  });

  it('gives support staff ticket access without key management', () => {
    const support = member(MemberRole.SUPPORT);
    expect(hasPermissions(support, ['ticket:create', 'ticket:comment'])).toBe(true);
    expect(hasPermissions(support, ['apikey:write'])).toBe(false);
  });

  it('reserves platform permissions for platform admins', () => {
    expect(hasPermissions(member(MemberRole.OWNER), ['ticket:transition'])).toBe(false);
    expect(hasPermissions(member(MemberRole.VIEWER, UserRole.ADMIN), ['ticket:transition'])).toBe(
      true,
    );
  });

  it('requires every listed permission', () => {
    expect(hasPermissions(member(MemberRole.DEVELOPER), ['apikey:write', 'member:manage'])).toBe(
      false,
    );
    expect(permissionsFor(member(MemberRole.OWNER))).toContain('member:manage');
  });
});
