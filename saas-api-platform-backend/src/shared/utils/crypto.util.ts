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
  // Bound the local-part match and never expose one- or two-character aliases.
  masked = masked.replace(
    /([a-zA-Z0-9._%+-]{1,64})@([a-zA-Z0-9.-]{1,253}\.[a-zA-Z]{2,63})/g,
    (_match, local: string, domain: string) =>
      (local.length > 2 ? local.slice(0, 2) : '') + '***@' + domain,
  );
  masked = masked.replace(/\b\d(?:[ -]*\d){12,18}\b/g, (text) => {
    const digits = text.replace(/\D/g, '');
    return isCardNumber(digits) ? `****-****-****-${digits.slice(-4)}` : text;
  });
  // Vietnamese phone numbers, national (0912345678) and international (+84 912 345 678).
  masked = masked.replace(
    /(?<![\w+])(\+?84|0)((?:[ -]?\d){9})(?!\d)/g,
    (text, prefix: string, rest: string) => {
      const digits = rest.replace(/\D/g, '');
      return /^[35789]/.test(digits)
        ? `${prefix}${digits.slice(0, 3)}****${digits.slice(-2)}`
        : text;
    },
  );
  return masked;
}

/**
 * Card numbers have 13 to 19 digits. So few of the shorter ones are cards (a time in
 * milliseconds has 13 digits) that those must also start like one and pass the check digit.
 */
function isCardNumber(digits: string): boolean {
  if (digits.length >= 16) return true;
  if (!/^(4\d{12}|3[0689]\d{12}|3[47]\d{13}|(?:2131|1800)\d{11})$/.test(digits)) return false;
  const sum = [...digits].reverse().reduce((total, digit, index) => {
    const value = Number(digit) * (index % 2 ? 2 : 1);
    return total + (value > 9 ? value - 9 : value);
  }, 0);
  return sum % 10 === 0;
}
