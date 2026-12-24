import { describe, expect, it } from 'vitest';
import { config, consoleLink } from './config';

describe('consoleLink', () => {
  it('opens the console in the language of the page', () => {
    expect(consoleLink('login', 'ja')).toBe(`${config.consoleUrl}/login?lang=ja`);
  });

  it('carries the chosen plan', () => {
    expect(consoleLink('register', 'ko', 'GROWTH')).toBe(
      `${config.consoleUrl}/register?plan=GROWTH&lang=ko`,
    );
  });
});

describe('config', () => {
  it('names no coupon and no support address unless they are set', () => {
    expect(config.promoCode).toBe('');
    expect(config.supportEmail).toBe('');
  });
});
