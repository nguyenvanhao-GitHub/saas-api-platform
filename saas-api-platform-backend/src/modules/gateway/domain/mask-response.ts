import { TextDecoder } from 'util';
import { maskPiiData } from '../../../shared/utils/crypto.util';

const fields = new Set([
  'email',
  'emailaddress',
  'phone',
  'mobile',
  'phonenumber',
  'mobilephone',
  'telephone',
  'sodienthoai',
  'card',
  'cardno',
  'cardnumber',
  'creditcard',
  'pan',
  'bankaccount',
  'accountnumber',
  'iban',
  'cvv',
  'cvc',
  'password',
  'secret',
  'apikey',
  'token',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'nationalid',
  'cccd',
  'cmnd',
  'passport',
  'passportnumber',
  'ssn',
  'address',
  'dateofbirth',
]);
const display = new Set([
  'email',
  'emailaddress',
  'phone',
  'phonenumber',
  'mobile',
  'mobilephone',
  'telephone',
  'sodienthoai',
  'card',
  'cardno',
  'cardnumber',
  'creditcard',
  'pan',
]);

/** Validate first, then rewrite JSON tokens without rounding large numbers or dropping duplicate fields. */
function maskJson(raw: string): string {
  JSON.parse(raw);
  let field = '';
  let depth = 0;
  // Set while inside an object or list that belongs to a sensitive field, such as
  // "address": {...}. Every value in there is hidden, whatever its own name.
  let hiddenFrom = 0;
  // A colon immediately after a string identifies a property name. Escape
  // sequences are decoded before checking both names and string values.
  return raw.replace(
    /"(?:[^"\\]|\\.)*"(?:\s*:)?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|[{}[\]]/g,
    (token) => {
      if (token.endsWith(':')) {
        const name: string = JSON.parse(token.slice(0, token.lastIndexOf('"') + 1));
        field = name.toLowerCase().replace(/[\s_-]/g, '');
        // Names can carry data too: {"phone": {"0912345678": "home"}}.
        const masked = hiddenFrom ? maskPiiData(name) : name;
        return masked === name ? token : JSON.stringify(masked) + ':';
      }
      const key = field;
      field = '';
      const sensitive = fields.has(key);
      if (token === 'null') return token;
      if (token === '{' || token === '[') {
        depth += 1;
        if (sensitive && !hiddenFrom) hiddenFrom = depth;
        return token;
      }
      if (token === '}' || token === ']') {
        if (hiddenFrom === depth) hiddenFrom = 0;
        depth -= 1;
        return token;
      }
      if (hiddenFrom) return '"***"';
      if (!token.startsWith('"')) return sensitive ? '"***"' : token;
      if (sensitive && !display.has(key)) return '"***"';
      const value: string = JSON.parse(token);
      const masked = maskPiiData(value);
      if (sensitive && masked === value) return '"***"';
      return masked === value ? token : JSON.stringify(masked);
    },
  );
}

/** What a policy makes of a text: JSON field by field, anything else as plain text. */
export function previewMask(payload: string): string {
  try {
    return maskJson(payload);
  } catch {
    return maskPiiData(payload);
  }
}

export function maskResponse(bytes: Buffer, contentType: string): Buffer {
  if (bytes.length === 0) return bytes; // e.g. 201 Created without a body
  const type = contentType.toLowerCase().trim();
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (/^application\/(?:[a-z0-9.+-]+\+)?json(?:\s*;\s*charset="?utf-8"?)?$/.test(type)) {
    return Buffer.from(maskJson(text));
  }
  if (/^text\/plain(?:\s*;\s*charset="?utf-8"?)?$/.test(type))
    return Buffer.from(maskPiiData(text));
  throw new Error('Unsupported media type');
}
