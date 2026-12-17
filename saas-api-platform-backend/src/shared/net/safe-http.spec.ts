import { assertSafeUrl, parseHostList, UnsafeDestinationError } from './safe-http';

const production = { allowPrivateHosts: parseHostList('sample-upstream'), allowHttp: false };
const development = { ...production, allowHttp: true };

describe('assertSafeUrl', () => {
  it('requires https in production', async () => {
    await expect(assertSafeUrl('http://93.184.216.34/hook', production)).rejects.toBeInstanceOf(
      UnsafeDestinationError,
    );
    await expect(assertSafeUrl('https://93.184.216.34/hook', production)).resolves.toBeInstanceOf(
      URL,
    );
  });

  it('accepts plain http in development', async () => {
    await expect(assertSafeUrl('http://93.184.216.34/hook', development)).resolves.toBeInstanceOf(
      URL,
    );
  });

  it('accepts http for an operator-listed internal host, even in production', async () => {
    const url = await assertSafeUrl('http://sample-upstream:4000/fx', production);
    expect(url.hostname).toBe('sample-upstream');
  });

  it.each([
    'https://127.0.0.1/admin',
    'https://10.0.0.5/',
    'https://169.254.169.254/latest/meta-data',
    'https://[::1]/',
  ])('refuses the private address %s', async (target) => {
    await expect(assertSafeUrl(target, production)).rejects.toBeInstanceOf(UnsafeDestinationError);
  });

  it('refuses credentials in the URL and unsupported schemes', async () => {
    await expect(
      assertSafeUrl('https://user:pass@93.184.216.34/', production),
    ).rejects.toBeInstanceOf(UnsafeDestinationError);
    await expect(assertSafeUrl('ftp://93.184.216.34/', development)).rejects.toBeInstanceOf(
      UnsafeDestinationError,
    );
    await expect(assertSafeUrl('not a url', development)).rejects.toBeInstanceOf(
      UnsafeDestinationError,
    );
  });

  it('parses the allow-list case-insensitively and ignores blanks', () => {
    expect([...parseHostList(' Sample-Upstream , ,localhost ')]).toEqual([
      'sample-upstream',
      'localhost',
    ]);
  });
});
