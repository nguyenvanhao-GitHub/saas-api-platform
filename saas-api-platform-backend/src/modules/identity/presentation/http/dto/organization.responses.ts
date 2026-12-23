import { ApiProperty } from '@nestjs/swagger';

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
