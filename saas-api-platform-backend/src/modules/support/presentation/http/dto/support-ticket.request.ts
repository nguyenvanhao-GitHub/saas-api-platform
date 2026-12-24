import { PaginationQueryDto } from '../../../../../shared/http/pagination.dto';
import { Optional } from '../../../../../shared/http/validation';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  TicketPriority,
  TicketStatus,
} from '../../../domain/support-ticket.entity';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

const lowercase = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class CreateSupportTicketRequest {
  @ApiProperty({ example: 'API Gateway returns 429 during peak load' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiProperty({ example: 'Need burst capacity increased to 200 req/min.' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(10_000)
  description: string;

  @ApiPropertyOptional({ example: 'API_GATEWAY' })
  @Optional()
  @IsString()
  @MaxLength(64)
  category?: string;

  @ApiPropertyOptional({ enum: TICKET_PRIORITIES })
  @Optional()
  @IsIn(TICKET_PRIORITIES)
  priority?: TicketPriority;
}

export class TransitionTicketStatusRequest {
  @ApiProperty({
    enum: TICKET_STATUSES,
  })
  @IsIn(TICKET_STATUSES)
  status: TicketStatus;

  @ApiPropertyOptional({
    example: 'admin@saas-platform.com',
    description: 'An administrator to hand the ticket to; by default who moves it first keeps it',
  })
  @Optional()
  @Transform(lowercase)
  @IsEmail()
  @MaxLength(64)
  assigneeEmail?: string;
}

export class AddTicketCommentRequest {
  @ApiProperty({ example: 'Investigating Redis rate-limit bucket logs now.' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  body: string;

  @ApiPropertyOptional({ default: false })
  @Optional()
  @IsBoolean()
  isInternal?: boolean;
}

export class ListSupportTicketsQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: TICKET_STATUSES })
  @Optional()
  @IsIn(TICKET_STATUSES)
  status?: TicketStatus;

  @ApiPropertyOptional({ enum: TICKET_PRIORITIES })
  @Optional()
  @IsIn(TICKET_PRIORITIES)
  priority?: TicketPriority;
}
