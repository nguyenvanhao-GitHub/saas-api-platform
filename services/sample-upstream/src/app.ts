import express, { NextFunction, Request, Response } from 'express';

/**
 * A deliberately small "customer API" that the gateway proxies to.
 * Plain Express (no framework) so it doubles as a reference for Express
 * routing, middleware and error handling.
 *
 *   GET  /health
 *   GET  /fx/rates                 VND exchange rates
 *   GET  /fx/rates/:currency       one rate
 *   POST /fx/convert               { from, to, amount }
 *   GET  /crm/customers            customer list (contains personal data)
 *   GET  /crm/customers/:id        one customer
 *   GET  /lab/slow?ms=2000         delayed response (gateway timeout demo)
 *   GET  /lab/status/:code         any status code (circuit breaker demo)
 *   GET  /lab/echo                 echoes method, path, query and headers
 */

const RATES_TO_VND: Record<string, number> = {
  USD: 25450,
  EUR: 27680,
  JPY: 168.5,
  GBP: 32120,
  SGD: 18890,
  KRW: 18.4,
};

const CUSTOMERS = [
  { id: 1, name: 'Nguyễn Văn An', email: 'nguyenvanan@gmail.com', phone: '0912345678', card: '4111 1111 1111 1111', tier: 'GOLD' },
  { id: 2, name: 'Trần Thị Bình', email: 'tranthibinh@yahoo.com', phone: '0987654321', card: '5500 0000 0000 0004', tier: 'SILVER' },
  { id: 3, name: 'Lê Hoàng Cường', email: 'lehoangcuong@outlook.com', phone: '0901234567', card: '3400 000000 00009', tier: 'STANDARD' },
];

/** Express 4 does not forward rejected promises to the error handler; this does. */
const asyncHandler =
  (handler: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
  };

class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  // Request log middleware: one line per request, written when it finishes.
  app.use((req, res, next) => {
    if (process.env.NODE_ENV === 'test') return next();
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - started) / 1e6;
      console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(1)}ms`);
    });
    next();
  });

  app.get('/health', (_req, res) => {
    res.json({ status: 'UP', uptimeSeconds: Math.round(process.uptime()) });
  });

  // ---- FX ------------------------------------------------------------------
  const fx = express.Router();
  fx.get('/rates', (_req, res) => {
    res.json({ base: 'VND', updatedAt: new Date().toISOString(), rates: RATES_TO_VND });
  });
  fx.get('/rates/:currency', (req, res) => {
    const currency = req.params.currency.toUpperCase();
    const rate = RATES_TO_VND[currency];
    if (!rate) throw new HttpError(404, `Unknown currency ${currency}`);
    res.json({ currency, vnd: rate });
  });
  fx.post('/convert', (req, res) => {
    const { from, to, amount } = req.body ?? {};
    const rateOf = (currency: unknown) => {
      const code = String(currency).toUpperCase();
      return code === 'VND' ? 1 : RATES_TO_VND[code];
    };
    const fromRate = rateOf(from);
    const toRate = rateOf(to);
    if (!fromRate || !toRate || typeof amount !== 'number' || amount < 0) {
      throw new HttpError(400, 'Body must be { from, to, amount } with known currencies');
    }
    res.json({ from, to, amount, result: Number(((amount * fromRate) / toRate).toFixed(4)) });
  });
  app.use('/fx', fx);

  // ---- CRM (personal data: the gateway masks it via an endpoint policy) ----
  const crm = express.Router();
  crm.get('/customers', (_req, res) => {
    res.json({ data: CUSTOMERS, total: CUSTOMERS.length });
  });
  crm.get('/customers/:id', (req, res) => {
    const customer = CUSTOMERS.find((c) => c.id === Number(req.params.id));
    if (!customer) throw new HttpError(404, 'Customer not found');
    res.json(customer);
  });
  app.use('/crm', crm);

  // ---- Failure lab ---------------------------------------------------------
  const lab = express.Router();
  lab.get(
    '/slow',
    asyncHandler(async (req, res) => {
      const ms = Math.min(Number(req.query.ms ?? 2000), 30_000);
      await new Promise((resolve) => setTimeout(resolve, ms));
      res.json({ delayedMs: ms });
    }),
  );
  lab.get('/status/:code', (req, res) => {
    const code = Number(req.params.code);
    if (!Number.isInteger(code) || code < 200 || code > 599) throw new HttpError(400, 'Invalid status');
    res.status(code).json({ status: code });
  });
  lab.all('/echo', (req, res) => {
    res.json({ method: req.method, path: req.path, query: req.query, headers: req.headers, body: req.body });
  });
  app.use('/lab', lab);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Error-handling middleware: Express recognises it by its four arguments.
  // Errors from express.json() (malformed JSON, body too large) carry their
  // own 4xx status and must not turn into a 500.
  app.use((error: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      error instanceof HttpError
        ? error.status
        : error.status && error.status >= 400 && error.status < 500
          ? error.status
          : 500;
    res.status(status).json({ error: status === 500 ? 'Internal error' : error.message });
  });

  return app;
}
