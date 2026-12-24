import { ConfigService } from '@nestjs/config';
import { createServer, RequestListener, Server } from 'http';
import { AddressInfo } from 'net';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { SecretBox } from '../../../shared/utils/secret-box';
import { signWebhook, WebhookDispatcher } from './webhook-dispatcher';

const KEY = 'a'.repeat(64);

describe('WebhookDispatcher', () => {
  let server: Server | undefined;
  let dispatcher: WebhookDispatcher | undefined;

  afterEach(async () => {
    await dispatcher?.onApplicationShutdown();
    server?.closeAllConnections();
    await new Promise((resolve) => (server ? server.close(resolve) : resolve(undefined)));
    server = undefined;
  });

  /** Delivers one event to a receiver that answers with `listener`. */
  async function deliver(listener: RequestListener) {
    server = createServer(listener);
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const settings: Record<string, string> = {
      OUTBOUND_ALLOW_PRIVATE_HOSTS: '127.0.0.1',
      DATA_ENCRYPTION_KEY: KEY,
    };
    const prisma = {
      webhookEndpoint: {
        findUniqueOrThrow: () =>
          Promise.resolve({
            id: 'wh-1',
            targetUrl: `http://127.0.0.1:${port}/hook`,
            secretKey: new SecretBox(KEY).seal('whsec_test'),
          }),
      },
      webhookDeliveryLog: { create: ({ data }: { data: unknown }) => Promise.resolve(data) },
    };
    dispatcher = new WebhookDispatcher(
      { get: (key: string) => settings[key] } as unknown as ConfigService,
      prisma as unknown as PrismaService,
    );
    return dispatcher.deliver(
      {
        eventId: 'ev-1',
        occurredAt: new Date('2026-12-01T00:00:00Z'),
        endpointId: 'wh-1',
        eventType: 'invoice.paid',
        payload: { invoiceNumber: 'INV-1' },
      },
      2,
    );
  }

  it('signs the exact body with the decrypted secret and says when the event happened', async () => {
    let body = '';
    let signature = '';
    const log = await deliver((req, res) => {
      signature = String(req.headers['x-webhook-signature']);
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => res.end('thanks'));
    });
    expect(JSON.parse(body)).toEqual({
      id: 'ev-1',
      type: 'invoice.paid',
      createdAt: '2026-12-01T00:00:00.000Z',
      data: { invoiceNumber: 'INV-1' },
    });
    const timestamp = Number(/^t=(\d+),/.exec(signature)?.[1]);
    expect(signature).toBe(signWebhook(body, 'whsec_test', timestamp));
    expect(log).toMatchObject({ success: true, responseStatus: 200, responseBody: 'thanks' });
  });

  it('keeps only the start of an answer that never ends, without NUL characters', async () => {
    const started = Date.now();
    const log = await deliver((_req, res) => {
      const chunk = Buffer.from('\0ok'.repeat(400));
      const timer = setInterval(() => res.write(chunk), 5);
      res.on('close', () => clearInterval(timer));
    });
    expect(log.success).toBe(true);
    expect(log.responseBody).toMatch(/^(ok)+$/);
    expect(log.responseBody!.length).toBeLessThanOrEqual(1000);
    expect(Date.now() - started).toBeLessThan(4000);
  });

  it('reports the status or the reason of a failure', async () => {
    const refused = await deliver((_req, res) => {
      res.statusCode = 500;
      res.end('broken');
    });
    expect(refused).toMatchObject({ success: false, responseStatus: 500, retryCount: 2 });
  });

  it('gives an endpoint that does not answer five seconds in all', async () => {
    const log = await deliver(() => undefined);
    expect(log).toMatchObject({ success: false, responseStatus: null });
    expect(log.responseBody).toContain('TimeoutError');
  }, 8000);
});
