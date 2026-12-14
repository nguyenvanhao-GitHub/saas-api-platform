import * as crypto from 'crypto';

export function generateSecretKey(prefix = 'sk_live_'): string {
  return `${prefix}${crypto.randomBytes(18).toString('hex')}`;
}

export function maskApiKey(key?: string | null): string {
  if (!key) return '';
  if (key.length <= 12) return `${key.slice(0, 4)}****`;
  return `${key.slice(0, 10)}...${key.slice(-4)}`;
}

export function signHmacSha256(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export function maskPiiData(raw: string): string {
  if (!raw) return '';
  let masked = raw;
  // Mask emails
  masked = masked.replace(
    /([a-zA-Z0-9._%+-]{2})[a-zA-Z0-9._%+-]*@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g,
    '$1***@$2',
  );
  // Mask 13-19 digit credit cards
  masked = masked.replace(
    /\b(?:\d[ -]*?){12,15}(\d{4})\b/g,
    '****-****-****-$1',
  );
  // Mask Vietnam phone numbers
  masked = masked.replace(/\b(0[35789]\d{2})\d{4}(\d{2})\b/g, '$1****$2');
  return masked;
}
