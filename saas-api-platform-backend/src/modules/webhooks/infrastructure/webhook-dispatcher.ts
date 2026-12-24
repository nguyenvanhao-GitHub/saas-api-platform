import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { createHmac, randomUUID } from 'crypto';
import { Readable } from 'stream';
import { Agent, request } from 'undici';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { createSafeAgent, parseHostList } from '../../../shared/net/safe-http';
import { SecretBox } from '../../../shared/utils/secret-box';

export interface WebhookJob {
  eventId?: string;
  /** When it happened; the same on every attempt. */
  occurredAt?: Date;
  endpointId: string;
  eventType: string;
  payload: Record<string, unknown>;
}

/** What the owner of an endpoint sees of an attempt. */
export const DELIVERY_FIELDS = {
  id: true,
  eventType: true,
  payload: true,
  responseStatus: true,
  responseBody: true,
  latencyMs: true,
  retryCount: true,
  status: true,
  success: true,
  createdAt: true,
} satisfies Prisma.WebhookDeliveryLogSelect;

type Delivery = Prisma.WebhookDeliveryLogGetPayload<{ select: typeof DELIVERY_FIELDS }>;

/** For the whole attempt, from connecting to the end of the answer. */
const DELIVERY_TIMEOUT_MS = 5000;
const MAX_STORED_RESPONSE = 1000;

/**
 * Signs and POSTs webhook events to customer endpoints.
 *
 * Signature header follows the Stripe convention:
 *   X-Webhook-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">
 * Including the timestamp in the signed string lets receivers reject replays.
 */
export function signWebhook(body: string, secret: string, timestamp: number): string {
  const digest = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
  return `t=${timestamp},v1=${digest}`;
}

/**
 * The first characters of an answer. The rest is never read: a receiver could send
 * without end. PostgreSQL cannot store NUL characters in text, so they are dropped.
 */
async function readStart(body: Readable, limit: number): Promise<string> {
  const decoder = new TextDecoder();
  let text = '';
  try {
    for await (const chunk of body) {
      text += decoder.decode(chunk as Buffer, { stream: true });
      if (text.length >= limit) break;
    }
  } catch {
    // The status already says how it went; keep what arrived of the text.
  }
  return text.split('\0').join('').slice(0, limit);
}

@Injectable()
export class WebhookDispatcher implements OnApplicationShutdown {
  private readonly agent: Agent;
  private readonly secrets: SecretBox;

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.agent = createSafeAgent({
      allowPrivateHosts: parseHostList(config.get<string>('OUTBOUND_ALLOW_PRIVATE_HOSTS')),
      allowHttp: config.get<string>('NODE_ENV') !== 'production',
    });
    this.secrets = new SecretBox(config.get<string>('DATA_ENCRYPTION_KEY'));
  }

  async onApplicationShutdown() {
    await this.agent.close().catch(() => undefined);
  }

  /** One delivery attempt. Always records a log row, success or not. */
  async deliver(job: WebhookJob, attempt: number): Promise<Delivery> {
    const endpoint = await this.prisma.webhookEndpoint.findUniqueOrThrow({
      where: { id: job.endpointId },
    });
    const body = JSON.stringify({
      id: job.eventId ?? randomUUID(),
      type: job.eventType,
      createdAt: (job.occurredAt ?? new Date()).toISOString(),
      data: job.payload,
    });
    const secret = this.secrets.open(endpoint.secretKey);
    const timestamp = Math.floor(Date.now() / 1000);
    const started = Date.now();

    let status: number | null = null;
    let responseBody = '';
    try {
      const res = await request(endpoint.targetUrl, {
        method: 'POST',
        dispatcher: this.agent,
        headers: {
          'content-type': 'application/json',
          'user-agent': 'saas-api-platform-webhooks/1.0',
          'x-webhook-event': job.eventType,
          'x-webhook-signature': signWebhook(body, secret, timestamp),
        },
        body,
        signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
        maxRedirections: 0,
      });
      status = res.statusCode;
      responseBody = await readStart(res.body, MAX_STORED_RESPONSE);
    } catch (error) {
      const { name, message } = error as Error;
      responseBody = `${name}: ${message}`;
    }

    const success = status !== null && status >= 200 && status < 300;
    return this.prisma.webhookDeliveryLog.create({
      data: {
        endpointId: endpoint.id,
        eventType: job.eventType,
        payload: body,
        responseStatus: status,
        responseBody,
        latencyMs: BigInt(Date.now() - started),
        retryCount: attempt,
        status: success ? 'DELIVERED' : 'FAILED',
        success,
      },
      select: DELIVERY_FIELDS,
    });
  }
}
