import { createHmac, timingSafeEqual } from 'crypto';

/** Many banks drop the dashes of a memo or replace them with spaces. */
const INVOICE_CODE_PATTERN = /INV[\s.-]*(\d{4})[\s.-]*(\d{1,10})/;

/** Pure rules for the VietQR bank-transfer flow. No I/O, fully unit-testable. */
export const VietQrRules = {
  /** Bank apps often uppercase or append text to the memo; find the invoice code inside it. */
  extractInvoiceNumber(transferContent: string): string | null {
    const match = transferContent.toUpperCase().match(INVOICE_CODE_PATTERN);
    return match ? `INV-${match[1]}-${match[2]}` : null;
  },

  /**
   * Work in integer cents: 19.99 * 25450 is 508745.49999999994 in floating
   * point, which would round down and under-charge by one dong.
   */
  usdToVnd(amountUsd: number, rate: number): number {
    const cents = Math.round(amountUsd * 100);
    return Math.round((cents * rate) / 100);
  },

  sign(rawBody: string | Buffer, secret: string): string {
    return createHmac('sha256', secret).update(rawBody).digest('hex');
  },

  /**
   * Constant-time comparison so an attacker cannot recover the expected
   * signature byte by byte from response timing.
   */
  verifySignature(
    rawBody: string | Buffer,
    signature: string | undefined,
    secret: string,
  ): boolean {
    if (!signature) return false;
    const expected = Buffer.from(VietQrRules.sign(rawBody, secret), 'hex');
    const received = Buffer.from(signature.replace(/^sha256=/, ''), 'hex');
    return expected.length === received.length && timingSafeEqual(expected, received);
  },
};
