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

    if (path.startsWith('/v1/profile/') || path.startsWith('/v2/profile/')) {
      const [, version, , item] = path.split('/');
      if (item === 'xml') {
        res.writeHead(200, { 'content-type': 'application/xml' });
        res.end('<email>alpha@example.test</email>');
        return;
      }
      if (item === 'zip') res.setHeader('content-encoding', 'gzip');
      if (item === 'broken') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end('{"email":"alpha@example.test"');
        return;
      }
      if (item === 'huge' || item === 'stream') {
        if (item === 'huge') res.setHeader('content-length', 1024 * 1024 + 1);
        res.writeHead(200, { 'content-type': 'text/plain' });
        res.write('alpha@example.test');
        res.end('x'.repeat(1024 * 1024 + 1 - 18));
        return;
      }
      res.setHeader('etag', '"private-version"');
      return send(res, 200, {
        version,
        locale: req.headers['accept-language'],
        email: 'alpha@example.test',
        rows: [{ national_id: '012345678912' }],
      });
    }
    if (path === '/fx/rates') return send(res, 200, { base: 'VND', rates: { USD: 25450 } });
    if (path === '/crm/customers/1') {
      return send(res, 200, { id: 1, email: 'nguyenvanan@gmail.com', phone: '0912345678' });
    }
    if (path === '/lab/slow') {
      const ms = Number(url.searchParams.get('ms') ?? 1000);
      const answer = Number(url.searchParams.get('status') ?? 200);
      setTimeout(() => send(res, answer, { delayedMs: ms }), ms).unref();
      return;
    }
    if (path === '/crm/customers/nested') {
      return send(res, 200, { id: 2, address: { street: '1 Le Loi', city: 'HCM' } });
    }
    if (path === '/crm/customers/empty') {
      res.writeHead(201, { location: '/customers/9' });
      return void res.end();
    }
    // Announces JSON, then hangs up halfway through it.
    if (path === '/crm/customers/cut') {
      res.writeHead(200, { 'content-type': 'application/json', 'content-length': 500 });
      res.write('{"email":');
      setTimeout(() => res.destroy(), 20);
      return;
    }
    // Answers only once the whole request body has arrived.
    if (path === '/lab/upload') {
      req.on('error', () => undefined);
      req.on('end', () => send(res, 200, { received: true })).resume();
      return;
    }
    // Sends the headers, then hangs up without the promised body.
    if (path === '/lab/cut') {
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': 500 });
      res.flushHeaders();
      setImmediate(() => res.destroy());
      return;
    }
    const status = path.match(/^\/lab\/status\/(\d{3})$/);
    if (status) return send(res, Number(status[1]), { status: Number(status[1]) });
    // Tells what arrived: the raw path, the query and the body.
    if (path.startsWith('/lab/echo')) {
      let body = '';
      req.on('error', () => undefined);
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () =>
        send(res, 200, { method: req.method, path, query: url.search, body: body.slice(0, 100) }),
      );
      return;
    }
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
