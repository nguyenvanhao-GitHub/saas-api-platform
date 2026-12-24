import { ApiProperty } from '@nestjs/swagger';
import { UserRole, UserStatus } from '@prisma/client';

/** An account, as its owner and the people who run the platform see it. */
export class UserResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'dev@acme.test' })
  email!: string;

  @ApiProperty({ example: 'Dev Nguyen' })
  fullName!: string;

  @ApiProperty({ enum: UserRole, description: 'Platform role (ADMIN runs the platform)' })
  role!: UserRole;

  @ApiProperty({ enum: UserStatus, description: 'A locked account cannot sign in' })
  status!: UserStatus;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;
}
