import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, User, UserRole, UserStatus } from '@prisma/client';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { toPageResponse } from '../../../shared/http/api-response';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { ListUsersQuery, UpdateProfileDto } from '../presentation/http/dto/user.dto';
import { UserResponse } from '../presentation/http/dto/user.responses';
import { t } from '../../../shared/i18n/translate';

/**
 * What clients see of an account. The rest of the row stays here: the password hash and,
 * in `updatedBy`, the administrator who locked it.
 */
export function toPublicUser(user: User): UserResponse {
  const { id, email, fullName, role, status, createdAt } = user;
  return { id, email, fullName, role, status, createdAt };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getProfile(current: AuthUser): Promise<UserResponse> {
    return toPublicUser(await this.findActive(current.userId));
  }

  async updateProfile(current: AuthUser, dto: UpdateProfileDto): Promise<UserResponse> {
    const updated = await this.prisma.user.update({
      where: { id: current.userId },
      data: { fullName: dto.fullName, updatedBy: current.email },
    });
    return toPublicUser(updated);
  }

  /**
   * Locks an account out, or lets it back in. Its sessions end at once and unlocking
   * does not revive them. API keys belong to the organization and keep working.
   */
  async setStatus(actor: AuthUser, id: string, status: UserStatus): Promise<UserResponse> {
    const user = await this.findActive(id);
    // This also covers the caller: administrators cannot lock each other or themselves out.
    if (user.role === UserRole.ADMIN) {
      throw new ForbiddenException(t('user.cannot_lock_admin'));
    }
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id, status: { not: status } },
        data: { status, sessionVersion: { increment: 1 }, updatedBy: actor.email },
      });
      if (count === 0) return;
      await this.audit.record(
        actor,
        {
          action: status === UserStatus.LOCKED ? 'USER_LOCKED' : 'USER_UNLOCKED',
          resourceType: 'USER',
          resourceId: id,
          description: user.email,
        },
        tx,
      );
    });
    return toPublicUser(await this.findActive(id));
  }

  async list(query: ListUsersQuery) {
    const contains = { contains: query.search, mode: 'insensitive' as const };
    const where: Prisma.UserWhereInput = {
      isDeleted: false,
      ...(query.search ? { OR: [{ email: contains }, { fullName: contains }] } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: query.size,
      }),
      this.prisma.user.count({ where }),
    ]);
    return toPageResponse(items.map(toPublicUser), total, query.page, query.size);
  }

  private async findActive(userId: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.isDeleted) throw new NotFoundException(t('user.not_found'));
    return user;
  }
}
