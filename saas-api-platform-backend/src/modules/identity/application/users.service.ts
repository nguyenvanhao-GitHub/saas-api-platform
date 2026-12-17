import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AuthUser } from '../../../shared/auth/auth-user';
import { toPageResponse } from '../../../shared/http/api-response';
import { PaginationQueryDto } from '../../../shared/http/pagination.dto';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { ChangePasswordDto, UpdateProfileDto } from '../presentation/http/dto/user.dto';
import { BCRYPT_COST } from './auth.service';
import { t } from '../../../shared/i18n/translate';

export type PublicUser = Omit<User, 'passwordHash'>;

/** Never return a password hash, whatever the caller does with the result. */
export function toPublicUser(user: User): PublicUser {
  const { passwordHash: _ignored, ...rest } = user;
  return rest;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(current: AuthUser): Promise<PublicUser> {
    return toPublicUser(await this.findActive(current.userId));
  }

  async updateProfile(current: AuthUser, dto: UpdateProfileDto): Promise<PublicUser> {
    const updated = await this.prisma.user.update({
      where: { id: current.userId },
      data: { fullName: dto.fullName, updatedBy: current.email },
    });
    return toPublicUser(updated);
  }

  async changePassword(current: AuthUser, dto: ChangePasswordDto): Promise<void> {
    const user = await this.findActive(current.userId);
    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new BadRequestException(t('user.wrong_password'));
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(dto.newPassword, BCRYPT_COST) },
    });
  }

  async list(query: PaginationQueryDto) {
    const where = { isDeleted: false };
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
