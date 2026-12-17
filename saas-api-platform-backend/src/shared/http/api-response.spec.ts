import { Prisma } from '@prisma/client';
import { normalizeJson, ok } from './api-response';

describe('normalizeJson', () => {
  it('turns Prisma Decimals into numbers, also when nested', () => {
    const invoice = {
      amount: new Prisma.Decimal('78.50'),
      product: { basePrice: new Prisma.Decimal('49') },
      lines: [{ unit: new Prisma.Decimal('0.005') }],
    };
    expect(normalizeJson(invoice)).toEqual({
      amount: 78.5,
      product: { basePrice: 49 },
      lines: [{ unit: 0.005 }],
    });
  });

  it('turns BigInt into numbers and keeps dates as ISO strings', () => {
    const at = new Date('2026-12-16T08:00:00.000Z');
    expect(normalizeJson({ hits: BigInt(42), at })).toEqual({
      hits: 42,
      at: '2026-12-16T08:00:00.000Z',
    });
  });

  it('is what ok() puts in the envelope', () => {
    expect(ok({ total: new Prisma.Decimal('1.25') }).data).toEqual({ total: 1.25 });
  });
});
