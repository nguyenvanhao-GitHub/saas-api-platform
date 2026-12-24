import { SecretBox } from './secret-box';

const KEY = 'a'.repeat(64);

describe('SecretBox', () => {
  it('encrypts with a fresh nonce and reads the value back', () => {
    const box = new SecretBox(KEY);
    const sealed = box.seal('whsec_secret');
    expect(sealed).not.toContain('secret');
    expect(sealed).not.toBe(box.seal('whsec_secret'));
    expect(sealed.length).toBeLessThanOrEqual(255);
    expect(box.open(sealed)).toBe('whsec_secret');
  });

  it('still reads values stored before a key was set', () => {
    expect(new SecretBox(KEY).open('whsec_old')).toBe('whsec_old');
    expect(new SecretBox().seal('whsec_dev')).toBe('whsec_dev');
  });

  it('refuses another key, a changed value and a missing key', () => {
    const sealed = new SecretBox(KEY).seal('whsec_secret');
    expect(() => new SecretBox('b'.repeat(64)).open(sealed)).toThrow();
    const changed = Buffer.from(sealed.slice(3), 'base64');
    changed[changed.length - 1] ^= 1;
    expect(() => new SecretBox(KEY).open('v1.' + changed.toString('base64'))).toThrow();
    expect(() => new SecretBox().open(sealed)).toThrow('DATA_ENCRYPTION_KEY');
  });
});
