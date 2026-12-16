import { createServer, IncomingMessage, Server, ServerResponse } from 'http';
import { AddressInfo } from 'net';

export interface UpstreamStub {
  baseUrl: string;
  /** Headers of the last request the stub received. */
  lastHeaders: () => IncomingMessage['headers'] | undefined;
  /** Number of requests that reached the stub for a path. */
  hits: (path: string) => number;
  close: () => Promise<void>;
}

/** Minimal upstream for e2e tests: real HTTP on 127.0.0.1, no mocks in the gateway. */
export async function startUpstreamStub(): Promise<UpstreamStub> {
  let lastHeaders: IncomingMessage['headers'] | undefined;
  const hits = new Map<string, number>();

  const send = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  const server: Server = createServer((req, res) => {
    lastHeaders = req.headers;
    const url = new URL(req.url ?? '/', 'http://stub');
    const path = url.pathname;
    hits.set(path, (hits.get(path) ?? 0) + 1);

    if (path === '/fx/rates') return send(res, 200, { base: 'VND', rates: { USD: 25450 } });
    if (path === '/crm/customers/1') {
      return send(res, 200, { id: 1, email: 'nguyenvanan@gmail.com', phone: '0912345678' });
    }
    if (path === '/lab/slow') {
      const ms = Number(url.searchParams.get('ms') ?? 1000);
      setTimeout(() => send(res, 200, { delayedMs: ms }), ms).unref();
      return;
    }
    const status = path.match(/^\/lab\/status\/(\d{3})$/);
    if (status) return send(res, Number(status[1]), { status: Number(status[1]) });
    if (path === '/lab/echo')
      return send(res, 200, { method: req.method, path, query: url.search });
    send(res, 404, { error: 'not found' });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    lastHeaders: () => lastHeaders,
    hits: (path) => hits.get(path) ?? 0,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
