import { ApiProperty } from '@nestjs/swagger';
import { MemberRole, MemberStatus } from '@prisma/client';
import { OrganizationSummaryResponse } from './auth.responses';

/** One of the organizations the caller belongs to. */
export class MyOrganizationResponse extends OrganizationSummaryResponse {
  @ApiProperty({ description: 'The one the session acts in' })
  current!: boolean;
}

/** The account of a member. */
export class MemberUserResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'teammate@example.com' })
  email!: string;

  @ApiProperty({ example: 'Dev Nguyen' })
  fullName!: string;
}

/** A member of an organization, or somebody who was invited to it. */
export class TeamMemberResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'teammate@example.com' })
  invitedEmail!: string;

  @ApiProperty({ enum: MemberRole })
  role!: MemberRole;

  @ApiProperty({ enum: MemberStatus, description: 'PENDING until the invitation is accepted' })
  status!: MemberStatus;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({
    type: MemberUserResponse,
    nullable: true,
    description: 'Null until the invitation is accepted',
  })
  user!: MemberUserResponse | null;
}

/** The organization the session acts in, with its members and open invitations. */
export class TeamResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Acme' })
  name!: string;

  @ApiProperty({ example: 'acme-1a2b3c' })
  slug!: string;

  @ApiProperty({ type: [TeamMemberResponse] })
  members!: TeamMemberResponse[];
}

/** An organization as the people who run the platform see it. */
export class AdminOrganizationResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Acme' })
  name!: string;

  @ApiProperty({ example: 'acme-1a2b3c' })
  slug!: string;

  @ApiProperty({ example: 'owner@acme.test' })
  ownerEmail!: string;

  @ApiProperty({ example: 4, description: 'Members who have joined' })
  members!: number;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  suspendedAt!: Date | null;

  @ApiProperty({ type: String, nullable: true })
  suspendedReason!: string | null;
}
