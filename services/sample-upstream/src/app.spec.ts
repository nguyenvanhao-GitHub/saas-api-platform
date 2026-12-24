import request from 'supertest';
import { createApp } from './app';

describe('sample upstream (Express)', () => {
  const app = createApp();

  it('reports health and hides the framework header', async () => {
    const res = await request(app).get('/health').expect(200);
    expect(res.body.status).toBe('UP');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  describe('FX router', () => {
    it('returns one rate, case-insensitively', async () => {
      const res = await request(app).get('/fx/rates/usd').expect(200);
      expect(res.body).toEqual({ currency: 'USD', vnd: 25450 });
    });

    it('answers 404 with a JSON error for an unknown currency', async () => {
      const res = await request(app).get('/fx/rates/xyz').expect(404);
      expect(res.body).toEqual({ error: 'Unknown currency XYZ' });
    });

    it('converts between two currencies', async () => {
      const res = await request(app)
        .post('/fx/convert')
        .send({ from: 'USD', to: 'VND', amount: 2 })
        .expect(200);
      expect(res.body.result).toBe(50900);
    });

    it('takes currency codes in lower case, VND included', async () => {
      const res = await request(app)
        .post('/fx/convert')
        .send({ from: 'vnd', to: 'usd', amount: 50900 })
        .expect(200);
      expect(res.body.result).toBe(2);
    });

    it('rejects an invalid body with 400', async () => {
      await request(app).post('/fx/convert').send({ from: 'USD', to: 'VND' }).expect(400);
      await request(app)
        .post('/fx/convert')
        .send({ from: 'USD', to: 'VND', amount: -1 })
        .expect(400);
    });

    it('answers 400, not 500, for malformed JSON', async () => {
      const res = await request(app)
        .post('/fx/convert')
        .set('Content-Type', 'application/json')
        .send('{"from": "USD",')
        .expect(400);
      expect(res.body.error).toBeDefined();
    });

    it('answers 413 for a body over the limit', async () => {
      await request(app)
        .post('/fx/convert')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify({ padding: 'x'.repeat(200 * 1024) }))
        .expect(413);
    });
  });

  describe('CRM router', () => {
    it('returns customers with the personal data the gateway is meant to mask', async () => {
      const res = await request(app).get('/crm/customers/2').expect(200);
      expect(res.body.email).toBe('tranthibinh@yahoo.com');
      expect(res.body.card).toMatch(/^5500/);
    });

    it('answers 404 for an unknown customer', async () => {
      await request(app).get('/crm/customers/99').expect(404);
    });
  });

  describe('failure lab', () => {
    it('returns the status code it is asked for', async () => {
      await request(app).get('/lab/status/503').expect(503);
      await request(app).get('/lab/status/abc').expect(400);
    });

    it('delays the response through the async handler', async () => {
      const res = await request(app).get('/lab/slow?ms=20').expect(200);
      expect(res.body).toEqual({ delayedMs: 20 });
    });

    it('echoes method, query and body', async () => {
      const res = await request(app).post('/lab/echo?x=1').send({ hello: 'world' }).expect(200);
      expect(res.body).toMatchObject({ method: 'POST', query: { x: '1' }, body: { hello: 'world' } });
    });
  });

  it('answers 404 with JSON for unknown routes', async () => {
    const res = await request(app).get('/nope').expect(404);
    expect(res.body).toEqual({ error: 'Not found' });
  });
});
