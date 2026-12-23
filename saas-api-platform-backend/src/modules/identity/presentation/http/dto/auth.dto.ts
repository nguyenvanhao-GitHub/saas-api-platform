import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, Length, Matches, MaxLength } from 'class-validator';
import { Optional } from '../../../../../shared/http/validation';
import { t } from '../../../../../shared/i18n/translate';

export const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;
/** Evaluated when validation runs, so it follows the request's language. */
export const PASSWORD_MESSAGE = () => t('auth.password_rule');

const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class ActionTokenDto {
  @ApiProperty()
  @Matches(/^[a-f0-9]{64}$/)
  token!: string;
}
export class ResetDto extends ActionTokenDto {
  @ApiProperty()
  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  password!: string;
}
export class RecoveryDto {
  @ApiProperty()
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(64)
  email!: string;
}

export class RegisterDto {
  @ApiProperty({ example: 'dev@example.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(64)
  email!: string;

  @ApiProperty({ example: 'Secret123' })
  @IsString()
  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  password!: string;

  @ApiProperty({ example: 'Nguyễn Văn A' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 100)
  fullName!: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  currentPassword!: string;

  @ApiProperty()
  @IsString()
  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  newPassword!: string;
}

export class LoginDto {
  @ApiPropertyOptional({
    description: 'Authenticator code for platform administrators',
    pattern: '^[0-9]{6}$',
  })
  @Optional()
  @IsString()
  @Matches(/^[0-9]{6}$/)
  otp?: string;

  @ApiProperty({ example: 'dev@saas-platform.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Dev@123456' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password!: string;
}
