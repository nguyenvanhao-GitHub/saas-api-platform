import { SetMetadata, CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthUserPayload } from '../../core/auth/auth-guards';

export const PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(PUBLIC_KEY, true);

export const PERMISSIONS_KEY = 'requiredPermissions';
export const RequirePermission = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

const ROLE_PERMISSION_MATRIX: Record<string, string[]> = {
  ROLE_ADMIN: ['*'],
  ROLE_DEVELOPER: [
    'ticket:read',
    'ticket:create',
    'ticket:comment',
    'billing:calculate',
    'gateway:execute',
  ],
};

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const required = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest();
    const user = req.user as AuthUserPayload | undefined;
    if (!user?.role) return false;

    const granted = ROLE_PERMISSION_MATRIX[user.role] || [];
    if (granted.includes('*')) return true;
    return required.every((perm) => granted.includes(perm));
  }
}
