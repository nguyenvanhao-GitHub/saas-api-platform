import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

const PREFIX = 'v1.';
const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * Encrypts secrets that must stay readable for the platform, such as webhook signing
 * secrets, with AES-256-GCM. A copy of the database alone then does not give them away.
 *
 * Without a key (development) values are stored as they are. Values stored before a key
 * was set are still read, and become encrypted the next time they are saved.
 */
export class SecretBox {
  private readonly key: Buffer | null;

  constructor(hexKey?: string) {
    this.key = hexKey ? Buffer.from(hexKey, 'hex') : null;
  }

  seal(secret: string): string {
    if (!this.key) return secret;
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
  }

  open(stored: string): string {
    if (!stored.startsWith(PREFIX)) return stored;
    if (!this.key) throw new Error('DATA_ENCRYPTION_KEY is needed to read a stored secret');
    const data = Buffer.from(stored.slice(PREFIX.length), 'base64');
    const decipher = createDecipheriv('aes-256-gcm', this.key, data.subarray(0, IV_BYTES));
    decipher.setAuthTag(data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([
      decipher.update(data.subarray(IV_BYTES + TAG_BYTES)),
      decipher.final(),
    ]).toString('utf8');
  }
}
