import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WebhookDeliveryLog } from '@prisma/client';
import { createHmac, randomUUID } from 'crypto';
import { Agent, request } from 'undici';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { createSafeAgent, parseHostList } from '../../../shared/net/safe-http';

export interface WebhookJob {
  eventId?: string;
  endpointId: string;
  eventType: string;
  payload: Record<string, unknown>;
}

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

@Injectable()
export class WebhookDispatcher implements OnApplicationShutdown {
  private readonly agent: Agent;

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.agent = createSafeAgent({
      allowPrivateHosts: parseHostList(config.get<string>('OUTBOUND_ALLOW_PRIVATE_HOSTS')),
      allowHttp: config.get<string>('NODE_ENV') !== 'production',
    });
  }

  async onApplicationShutdown() {
    await this.agent.close().catch(() => undefined);
  }

  /** One delivery attempt. Always records a log row, success or not. */
  async deliver(job: WebhookJob, attempt: number): Promise<WebhookDeliveryLog> {
    const endpoint = await this.prisma.webhookEndpoint.findUniqueOrThrow({
      where: { id: job.endpointId },
    });
    const body = JSON.stringify({
      id: job.eventId ?? randomUUID(),
      type: job.eventType,
      data: job.payload,
    });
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
          'x-webhook-signature': signWebhook(body, endpoint.secretKey, timestamp),
        },
        body,
        headersTimeout: DELIVERY_TIMEOUT_MS,
        bodyTimeout: DELIVERY_TIMEOUT_MS,
        maxRedirections: 0,
      });
      status = res.statusCode;
      responseBody = (await res.body.text()).slice(0, MAX_STORED_RESPONSE);
    } catch (error) {
      responseBody = error instanceof Error ? `${error.name}: ${error.message}` : 'Unknown error';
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
    });
  }
}
