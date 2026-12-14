import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../auth/schemas/user.schema';
import {
  CreateTicketDto,
  QueryTicketDto,
  UpdateTicketStatusDto,
} from './dto/ticket.dto';
import { TicketsService } from './tickets.service';

@ApiTags('Tickets')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new support ticket (emits Socket.IO event)' })
  create(
    @Body() dto: CreateTicketDto,
    @Req() req: { user: { email: string } },
  ) {
    return this.ticketsService.create(dto, req.user.email);
  }

  @Get()
  @ApiOperation({ summary: 'List tickets with pagination and Redis caching' })
  findAll(@Query() query: QueryTicketDto) {
    return this.ticketsService.findAll(query);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get aggregated ticket counts by status (cached)' })
  stats() {
    return this.ticketsService.getStats();
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update ticket status and broadcast realtime update' })
  updateStatus(@Param('id') id: string, @Body() dto: UpdateTicketStatusDto) {
    return this.ticketsService.updateStatus(id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN, UserRole.AGENT)
  @ApiOperation({ summary: 'Delete a ticket (ADMIN or AGENT only)' })
  remove(@Param('id') id: string) {
    return this.ticketsService.remove(id);
  }
}
