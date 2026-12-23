import { PaginationQueryDto } from '../../../../../shared/http/pagination.dto';
import { Optional } from '../../../../../shared/http/validation';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { TicketPriority, TicketStatus } from '../../../domain/support-ticket.entity';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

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

  @ApiPropertyOptional({ enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] })
  @Optional()
  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'URGENT'])
  priority?: TicketPriority;
}

export class TransitionTicketStatusRequest {
  @ApiProperty({
    enum: ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'],
  })
  @IsIn(['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'])
  status: TicketStatus;

  @ApiPropertyOptional({ example: 'admin@saas-platform.com' })
  @Optional()
  @IsString()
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
  @ApiPropertyOptional({ enum: ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'] })
  @Optional()
  @IsIn(['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'])
  status?: TicketStatus;

  @ApiPropertyOptional({ enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] })
  @Optional()
  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'URGENT'])
  priority?: TicketPriority;
}
