import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model } from 'mongoose';
import { RedisCacheService } from '../cache/redis-cache.service';
import { EventsGateway } from '../events/events.gateway';
import {
  CreateTicketDto,
  QueryTicketDto,
  UpdateTicketStatusDto,
} from './dto/ticket.dto';
import {
  Ticket,
  TicketDocument,
  TicketPriority,
  TicketStatus,
} from './schemas/ticket.schema';

@Injectable()
export class TicketsService {
  private readonly cachePrefix = 'tickets:';

  constructor(
    @InjectModel(Ticket.name)
    private readonly ticketModel: Model<TicketDocument>,
    private readonly cache: RedisCacheService,
    private readonly events: EventsGateway,
  ) {}

  async create(dto: CreateTicketDto, createdBy: string) {
    const code = `TKT-${Date.now().toString(36).toUpperCase()}`;
    const created = await this.ticketModel.create({
      code,
      title: dto.title.trim(),
      description: dto.description.trim(),
      priority: dto.priority ?? TicketPriority.MEDIUM,
      category: dto.category?.trim() || 'GENERAL',
      status: TicketStatus.OPEN,
      createdBy,
    });

    const plain = created.toObject();
    await this.cache.delByPrefix(this.cachePrefix);
    this.events.emitTicketCreated(plain);
    return plain;
  }

  async findAll(query: QueryTicketDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const cacheKey = `${this.cachePrefix}list:${query.status ?? 'ALL'}:${query.priority ?? 'ALL'}:${page}:${limit}`;

    const cached = await this.cache.get(cacheKey);
    if (cached) {
      return { ...(cached as object), cached: true };
    }

    const filter: FilterQuery<TicketDocument> = {};
    if (query.status) filter.status = query.status;
    if (query.priority) filter.priority = query.priority;

    const [items, total] = await Promise.all([
      this.ticketModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.ticketModel.countDocuments(filter),
    ]);

    const result = {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
      cached: false,
    };

    await this.cache.set(cacheKey, result, 60);
    return result;
  }

  async getStats() {
    const cacheKey = `${this.cachePrefix}stats`;
    const cached = await this.cache.get(cacheKey);
    if (cached) {
      return { ...(cached as object), cached: true };
    }

    const rows = await this.ticketModel.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    const summary: Record<string, number> = {
      OPEN: 0,
      IN_PROGRESS: 0,
      RESOLVED: 0,
      CLOSED: 0,
    };
    for (const row of rows) {
      summary[row._id] = row.count;
    }

    const result = { summary, cached: false };
    await this.cache.set(cacheKey, result, 60);
    return result;
  }

  async updateStatus(id: string, dto: UpdateTicketStatusDto) {
    const updated = await this.ticketModel
      .findByIdAndUpdate(
        id,
        {
          $set: {
            status: dto.status,
            ...(dto.assignee !== undefined ? { assignee: dto.assignee } : {}),
          },
        },
        { new: true },
      )
      .lean();

    if (!updated) {
      throw new NotFoundException(`Ticket ${id} not found`);
    }

    await this.cache.delByPrefix(this.cachePrefix);
    this.events.emitTicketUpdated(updated);
    return updated;
  }

  async remove(id: string) {
    const deleted = await this.ticketModel.findByIdAndDelete(id).lean();
    if (!deleted) {
      throw new NotFoundException(`Ticket ${id} not found`);
    }

    await this.cache.delByPrefix(this.cachePrefix);
    this.events.emitTicketDeleted(id);
    return { deleted: true, id };
  }
}
