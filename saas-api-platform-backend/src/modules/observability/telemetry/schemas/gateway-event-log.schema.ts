import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type GatewayEventLogDocument = HydratedDocument<GatewayEventLog>;

@Schema({ collection: 'gateway_event_logs', timestamps: true })
export class GatewayEventLog {
  @Prop({ type: String, required: true, index: true })
  organizationId: string;

  @Prop({ type: String })
  upstreamApiId?: string;

  @Prop({ type: String })
  apiKeyId?: string;

  @Prop({ type: String, required: true })
  endpoint: string;

  @Prop({ type: String, default: 'POST' })
  method: string;

  @Prop({ type: Number, required: true })
  statusCode: number;

  @Prop({ type: Number, required: true })
  latencyMs: number;

  @Prop({ type: String, default: '127.0.0.1' })
  clientIp: string;
}

export const GatewayEventLogSchema = SchemaFactory.createForClass(GatewayEventLog);

// Compound indexes for high-throughput analytics queries
GatewayEventLogSchema.index({ endpoint: 1, createdAt: -1 });
GatewayEventLogSchema.index({ statusCode: 1, createdAt: -1 });
GatewayEventLogSchema.index({ organizationId: 1, createdAt: -1 });
// Raw request logs are only useful for a limited window: MongoDB deletes
// documents automatically 30 days after creation.
GatewayEventLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });
