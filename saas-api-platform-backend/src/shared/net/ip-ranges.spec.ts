import { isPrivateIp, parseCidr } from './ip-ranges';
import { assertSafeUrl, parseHostList, UnsafeDestinationError } from './safe-http';

describe('isPrivateIp', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.10',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    'fd12:3456::1',
    'fe80::1',
    '::ffff:10.0.0.1',
    '::ffff:7f00:1', // 127.0.0.1 in hexadecimal
    '::127.0.0.1',
    '64:ff9b::10.0.0.1', // NAT64
    '2002:a9fe:a9fe::1', // 6to4 around 169.254.169.254
    '[fd00::1]',
    'fe80::1%eth0',
    'not-an-ip',
  ])('blocks %s', (ip) => {
    expect(isPrivateIp(ip)).toBe(true);
  });

  it.each([
    '8.8.8.8',
    '1.1.1.1',
    '172.32.0.1',
    '203.0.113.10',
    '2606:4700:4700::1111',
    '64:ff9b::8.8.8.8',
    '2002:808:808::1',
  ])('allows public %s', (ip) => {
    expect(isPrivateIp(ip)).toBe(false);
  });
});

describe('parseCidr', () => {
  it.each(['10.0.0.0/8', '203.0.113.7', '0.0.0.0/0', '2001:db8::/32', '::1/128'])(
    'accepts %s',
    (text) => expect(parseCidr(text)).not.toBeNull(),
  );

  it.each([
    '999.1.1.1',
    '10.0.0.0/33',
    '10.0.0.0/',
    '10.0.0/8',
    '::1/129',
    '10.0.0.1/8/8',
    'x',
    '',
  ])('refuses "%s"', (text) => expect(parseCidr(text)).toBeNull());
});

describe('assertSafeUrl', () => {
  const strict = { allowPrivateHosts: new Set<string>(), allowHttp: false };

  it('rejects non-https, credentials and private IP literals', async () => {
    await expect(assertSafeUrl('http://example.com', strict)).rejects.toBeInstanceOf(
      UnsafeDestinationError,
    );
    await expect(assertSafeUrl('https://user:pw@example.com', strict)).rejects.toBeInstanceOf(
      UnsafeDestinationError,
    );
    await expect(assertSafeUrl('https://127.0.0.1/hook', strict)).rejects.toBeInstanceOf(
      UnsafeDestinationError,
    );
    await expect(assertSafeUrl('https://[::1]/hook', strict)).rejects.toBeInstanceOf(
      UnsafeDestinationError,
    );
    await expect(assertSafeUrl('ftp://example.com', strict)).rejects.toBeInstanceOf(
      UnsafeDestinationError,
    );
  });

  it('lets explicitly allow-listed internal hosts through', async () => {
    const policy = {
      allowPrivateHosts: parseHostList(' Sample-Upstream ,localhost'),
      allowHttp: true,
    };
    await expect(assertSafeUrl('http://sample-upstream:4000', policy)).resolves.toBeInstanceOf(URL);
    await expect(assertSafeUrl('http://localhost:4000', policy)).resolves.toBeInstanceOf(URL);
  });
});
