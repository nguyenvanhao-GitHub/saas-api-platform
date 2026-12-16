import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Agent, errors, request } from 'undici';
import {
  createSafeAgent,
  parseHostList,
  UnsafeDestinationError,
} from '../../../shared/net/safe-http';
import {
  HeaderMap,
  UpstreamClient,
  UpstreamError,
  UpstreamRequest,
  UpstreamResponse,
} from '../application/ports';

/**
 * HTTP client for upstream APIs. Built on undici (the engine behind Node's
 * fetch) for keep-alive connection pooling and streaming bodies. The agent
 * re-validates every resolved IP, so an upstream whose DNS later points at
 * 127.0.0.1 or the cloud metadata endpoint is refused at connect time.
 */
@Injectable()
export class UndiciUpstreamClient implements UpstreamClient, OnModuleDestroy {
  private readonly agent: Agent;

  constructor(config: ConfigService) {
    this.agent = createSafeAgent(
      {
        allowPrivateHosts: parseHostList(config.get<string>('OUTBOUND_ALLOW_PRIVATE_HOSTS')),
        allowHttp: true,
      },
      { keepAliveTimeout: 10_000, connections: 128 },
    );
  }

  async send(req: UpstreamRequest): Promise<UpstreamResponse> {
    try {
      const res = await request(req.url, {
        method: req.method as 'GET',
        headers: req.headers,
        body: req.body,
        dispatcher: this.agent,
        headersTimeout: req.timeoutMs,
        bodyTimeout: req.timeoutMs,
        maxRedirections: 0,
      });
      return {
        status: res.statusCode,
        headers: res.headers as HeaderMap,
        body: res.body,
      };
    } catch (error) {
      throw this.translate(error);
    }
  }

  async onModuleDestroy() {
    await this.agent.close().catch(() => undefined);
  }

  private translate(error: unknown): UpstreamError {
    if (
      error instanceof errors.HeadersTimeoutError ||
      error instanceof errors.BodyTimeoutError ||
      error instanceof errors.ConnectTimeoutError
    ) {
      return new UpstreamError('timeout', 'Upstream did not respond in time');
    }
    const cause = (error as { cause?: unknown })?.cause;
    if (error instanceof UnsafeDestinationError || cause instanceof UnsafeDestinationError) {
      return new UpstreamError('blocked', 'Upstream resolves to a forbidden address');
    }
    return new UpstreamError('unreachable', (error as Error)?.message ?? 'Upstream unreachable');
  }
}
