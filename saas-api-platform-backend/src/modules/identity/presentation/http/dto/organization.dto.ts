import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MemberRole } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../../shared/http/pagination.dto';
import { Optional } from '../../../../../shared/http/validation';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateOrganizationDto {
  @ApiProperty({ example: 'Acme Payments' })
  @Transform(trim)
  @IsString()
  @Length(2, 120)
  name!: string;
}

export class RenameOrganizationDto extends CreateOrganizationDto {}

export class TransferOwnershipDto {
  @ApiProperty({ format: 'uuid', description: 'A member who has joined' })
  @IsUUID()
  memberId!: string;
}

export class ListOrganizationsQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Part of the name, the slug or the email of the owner' })
  @Optional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ description: 'Only suspended organizations' })
  @Optional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  suspended?: boolean;
}

export class SetOrganizationStatusDto {
  @ApiProperty()
  @IsBoolean()
  suspended!: boolean;

  @ApiPropertyOptional({
    example: 'Invoice INV-2026-0001 is overdue',
    description: 'Required to suspend; the owner reads it',
  })
  @ValidateIf((dto: SetOrganizationStatusDto) => dto.suspended === true)
  @Transform(trim)
  @IsString()
  @Length(3, 255)
  reason?: string;
}

export class SwitchOrganizationDto {
  @ApiProperty()
  @IsUUID()
  organizationId!: string;
}

export class InviteMemberDto {
  @ApiProperty({ example: 'teammate@example.com' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(64)
  email!: string;

  @ApiPropertyOptional({ enum: MemberRole, default: MemberRole.DEVELOPER })
  @Optional()
  @IsEnum(MemberRole)
  role: MemberRole = MemberRole.DEVELOPER;
}

export class UpdateMemberRoleDto {
  @ApiProperty({ enum: MemberRole })
  @IsEnum(MemberRole)
  role!: MemberRole;
}
