import { VietQrRules } from './vietqr.rules';

describe('VietQrRules', () => {
  const secret = 'test-webhook-secret';

  it('extracts the invoice number from a noisy transfer memo', () => {
    expect(VietQrRules.extractInvoiceNumber('ck thanh toan inv-2026-12345 cam on')).toBe(
      'INV-2026-12345',
    );
    // Banks drop or replace the dashes; the bank's own numbers follow after a space or dot.
    for (const memo of ['INV20261234567890', 'inv 2026 1234567890 CT', 'INV.2026.1234567890.123'])
      expect(VietQrRules.extractInvoiceNumber(memo)).toBe('INV-2026-1234567890');
    expect(VietQrRules.extractInvoiceNumber('chuyen tien an trua')).toBeNull();
  });

  it('converts USD to whole VND', () => {
    expect(VietQrRules.usdToVnd(19.99, 25450)).toBe(508746);
  });

  it('accepts a correct signature, with or without the sha256= prefix', () => {
    const body = JSON.stringify({ content: 'INV-2026-1', amount: 1000 });
    const signature = VietQrRules.sign(body, secret);
    expect(VietQrRules.verifySignature(body, signature, secret)).toBe(true);
    expect(VietQrRules.verifySignature(body, `sha256=${signature}`, secret)).toBe(true);
  });

  it('rejects a missing, malformed or tampered signature', () => {
    const body = JSON.stringify({ content: 'INV-2026-1', amount: 1000 });
    const signature = VietQrRules.sign(body, secret);
    expect(VietQrRules.verifySignature(body, undefined, secret)).toBe(false);
    expect(VietQrRules.verifySignature(body, 'not-hex', secret)).toBe(false);
    expect(VietQrRules.verifySignature(body.replace('1000', '9999'), signature, secret)).toBe(
      false,
    );
  });
});
