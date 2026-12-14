import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import {
  TicketPriority,
  TicketStatus,
} from '../../../domain/support-ticket.entity';

export class CreateSupportTicketRequest {
  @ApiProperty({ example: 'API Gateway returns 429 during peak load' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ example: 'Need burst capacity increased to 200 req/min.' })
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiPropertyOptional({ example: 'API_GATEWAY' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] })
  @IsOptional()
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
  @IsOptional()
  @IsString()
  assigneeEmail?: string;
}

export class AddTicketCommentRequest {
  @ApiProperty({ example: 'Investigating Redis rate-limit bucket logs now.' })
  @IsString()
  @IsNotEmpty()
  body: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isInternal?: boolean;
}
