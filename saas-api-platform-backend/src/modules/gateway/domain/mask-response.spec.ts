import { maskResponse, previewMask } from './mask-response';

describe('Mandatory response masking', () => {
  const mask = (data: string, type = 'application/json') =>
    maskResponse(Buffer.from(data), type).toString();
  it('previews exactly what the gateway will answer', () => {
    const payload = '{"card":"3400 000000 00009","cvv":"123","note":"a@demo.test","id":7}';
    expect(previewMask(payload)).toBe(mask(payload));
    expect(previewMask(payload)).toBe(
      '{"card":"****-****-****-0009","cvv":"***","note":"***@demo.test","id":7}',
    );
    expect(previewMask('call 0912345678')).toBe('call 0912****78');
  });
  it('decodes escaped keys and values and preserves unrelated large numeric identifiers', () => {
    const body = mask(
      String.raw`{"id":9007199254740993,"rows":[{"e\u006dail":"anne\u0040example.com","api_key":"private-demo","phoneNumber":1234567890,"cccd":"025002000012"}],"name":"Test","note":"a@demo.test"}`,
      'application/problem+json; charset=UTF-8',
    );
    expect(body).toContain('9007199254740993');
    expect(JSON.parse(body)).toEqual(
      expect.objectContaining({
        rows: [{ email: 'an***@example.com', api_key: '***', phoneNumber: '***', cccd: '***' }],
        name: 'Test',
        note: '***@demo.test',
      }),
    );
  });
  it.each(['application/xml', 'text/html', 'application/json; charset=iso-8859-1'])(
    'rejects %s',
    (type) => {
      expect(() => mask('{}', type)).toThrow();
    },
  );
  it('hides every value inside an object or a list that belongs to a sensitive field', () => {
    const body = mask(
      JSON.stringify({
        id: 7,
        address: { street: '1 Le Loi', geo: { lat: 10.77, points: [1, { zip: '700000' }] } },
        email: ['anne@example.com', null],
        phone: { '0912345678': true },
        city: 'HCM',
        list: [{ address: [] }, { name: 'Test' }],
      }),
    );
    expect(JSON.parse(body)).toEqual({
      id: 7,
      address: { street: '***', geo: { lat: '***', points: ['***', { zip: '***' }] } },
      email: ['***', null],
      phone: { '0912****78': '***' },
      city: 'HCM',
      list: [{ address: [] }, { name: 'Test' }],
    });
  });
  it('accepts an answer without a body', () => {
    expect(mask('')).toBe('');
    expect(mask('', '')).toBe('');
  });
  it('rejects malformed JSON and invalid UTF-8', () => {
    expect(() => mask('{')).toThrow();
    expect(() => maskResponse(Buffer.from([0xff]), 'text/plain')).toThrow();
  });
  it('keeps normal JSON valid when numeric PII is masked and handles short local parts', () => {
    expect(
      JSON.parse(
        mask('{"phone":123456789,"password":"p","email":"xy@example.test","unrelated":true}'),
      ),
    ).toEqual({ phone: '***', password: '***', email: '***@example.test', unrelated: true });
  });
});
