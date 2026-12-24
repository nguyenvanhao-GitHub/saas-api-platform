import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from './proxy';

function visit(path: string, headers: Record<string, string> = {}) {
  return proxy(new NextRequest(new URL(path, 'http://portal.test'), { headers }));
}

describe('proxy', () => {
  it('leaves paths that already have a language alone', () => {
    expect(visit('/ja/pricing')).toBeUndefined();
  });

  it('sends a visitor to the language of their browser', () => {
    const response = visit('/pricing?coupon=WELCOME50', { 'accept-language': 'ko-KR,ko;q=0.9' });
    expect(response?.status).toBe(307);
    expect(response?.headers.get('location')).toBe(
      'http://portal.test/ko/pricing?coupon=WELCOME50',
    );
  });

  it('prefers the language they picked before', () => {
    const response = visit('/', { 'accept-language': 'en', cookie: 'NEXT_LOCALE=zh' });
    expect(response?.headers.get('location')).toBe('http://portal.test/zh');
  });

  it('falls back to Vietnamese', () => {
    expect(visit('/docs', { cookie: 'NEXT_LOCALE=fr' })?.headers.get('location')).toBe(
      'http://portal.test/vi/docs',
    );
  });
});
