import { Injectable, OnApplicationShutdown } from '@nestjs/common';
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
export class UndiciUpstreamClient implements UpstreamClient, OnApplicationShutdown {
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
    // Enforce the per-route deadline even when the pool or DNS delays dispatch.
    // Once headers arrive, the stream keeps undici's idle body timeout.
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), req.timeoutMs);
    timer.unref();
    try {
      const res = await request(req.url, {
        signal: abort.signal,
        method: req.method as 'GET',
        headers: req.headers,
        body: req.body,
        dispatcher: this.agent,
        headersTimeout: req.timeoutMs,
        bodyTimeout: req.timeoutMs,
        maxRedirections: 0,
      });
      // The body can fail or be thrown away before anyone reads it: the client leaves
      // early, the upstream hangs up. Unheard, that error would end the whole process.
      // Whoever does read the body still gets it.
      res.body.on('error', () => undefined);
      return {
        status: res.statusCode,
        headers: res.headers as HeaderMap,
        body: res.body,
      };
    } catch (error) {
      if (abort.signal.aborted)
        throw new UpstreamError('timeout', 'Upstream did not respond in time');
      throw this.translate(error);
    } finally {
      clearTimeout(timer);
    }
  }

  async onApplicationShutdown() {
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
