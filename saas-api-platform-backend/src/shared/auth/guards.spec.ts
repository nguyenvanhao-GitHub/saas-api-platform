import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthUser } from './auth-user';
import { IS_PUBLIC_KEY, PERMISSIONS_KEY, ROLES_KEY } from './decorators';
import { PermissionsGuard, RolesGuard } from './guards';

const viewer: AuthUser = {
  userId: 'u-1',
  email: 'v@test',
  role: 'USER',
  orgId: 'org-1',
  orgRole: 'VIEWER',
};
const owner: AuthUser = { ...viewer, orgRole: 'OWNER' };

function context(user: AuthUser | undefined): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

function reflector(metadata: Record<string, unknown>): Reflector {
  return {
    getAllAndOverride: (key: string) => metadata[key],
  } as unknown as Reflector;
}

describe('PermissionsGuard', () => {
  it('lets public routes through without a user', () => {
    const guard = new PermissionsGuard(
      reflector({ [IS_PUBLIC_KEY]: true, [PERMISSIONS_KEY]: ['apikey:write'] }),
    );
    expect(guard.canActivate(context(undefined))).toBe(true);
  });

  it('allows routes that require no permission', () => {
    expect(new PermissionsGuard(reflector({})).canActivate(context(viewer))).toBe(true);
    const unverified = { ...viewer, orgRole: 'OWNER' as const, verificationRequired: true };
    expect(() =>
      new PermissionsGuard(reflector({ [PERMISSIONS_KEY]: ['apikey:write'] })).canActivate(
        context(unverified),
      ),
    ).toThrow(ForbiddenException);
    expect(
      new PermissionsGuard(reflector({ [PERMISSIONS_KEY]: ['apikey:read'] })).canActivate(
        context(unverified),
      ),
    ).toBe(true);
  });

  it('allows a member whose organization role grants every required permission', () => {
    const guard = new PermissionsGuard(reflector({ [PERMISSIONS_KEY]: ['apikey:write'] }));
    expect(guard.canActivate(context(owner))).toBe(true);
  });

  it('rejects a viewer trying to write', () => {
    const guard = new PermissionsGuard(reflector({ [PERMISSIONS_KEY]: ['apikey:write'] }));
    expect(() => guard.canActivate(context(viewer))).toThrow(ForbiddenException);
  });

  it('rejects a request without a user', () => {
    const guard = new PermissionsGuard(reflector({ [PERMISSIONS_KEY]: ['usage:read'] }));
    expect(() => guard.canActivate(context(undefined))).toThrow(ForbiddenException);
  });
});

describe('RolesGuard', () => {
  it('checks the platform role', () => {
    const guard = new RolesGuard(reflector({ [ROLES_KEY]: ['ADMIN'] }));
    expect(() => guard.canActivate(context(owner))).toThrow(ForbiddenException);
    expect(guard.canActivate(context({ ...owner, role: 'ADMIN' }))).toBe(true);
  });

  it('allows routes without a role requirement', () => {
    expect(new RolesGuard(reflector({})).canActivate(context(viewer))).toBe(true);
  });
});
