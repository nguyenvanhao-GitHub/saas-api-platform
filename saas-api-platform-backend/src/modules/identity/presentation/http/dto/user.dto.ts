import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsString, Length, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../../../shared/http/pagination.dto';
import { Optional } from '../../../../../shared/http/validation';

export class UpdateProfileDto {
  @ApiProperty({ example: 'Nguyễn Văn A' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 100)
  fullName!: string;
}

export class ListUsersQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Part of the email or the full name' })
  @Optional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class SetUserStatusDto {
  @ApiProperty({ enum: UserStatus })
  @IsEnum(UserStatus)
  status!: UserStatus;
}
