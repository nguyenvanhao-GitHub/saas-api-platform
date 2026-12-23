import { ArgumentMetadata, BadRequestException, Type } from '@nestjs/common';
import { AppValidationPipe } from '../../../../../shared/http/validation';
import {
  CreateApiKeyDto,
  CreateFirewallRuleDto,
  UpdateApiKeyDto,
  UpdateUpstreamApiDto,
} from './gateway.dto';

const pipe = new AppValidationPipe();
const parse = <T>(metatype: Type<T>, value: unknown): Promise<T> =>
  pipe.transform(value, { type: 'body', metatype } as ArgumentMetadata);

describe('Gateway input', () => {
  it.each(['203.0.113.0/24', '2001:db8::/32', ' 198.51.100.7 '])(
    'accepts the firewall range %s',
    async (cidrIp) => {
      const rule = await parse(CreateFirewallRuleDto, { ruleType: 'deny', cidrIp });
      expect(rule.cidrIp).toBe(cidrIp.trim());
    },
  );

  it.each(['999.1.1.1', '10.0.0.0/33', 'example.com', ''])(
    'refuses the firewall range "%s"',
    async (cidrIp) => {
      await expect(
        parse(CreateFirewallRuleDto, { ruleType: 'DENY', cidrIp }),
      ).rejects.toBeInstanceOf(BadRequestException);
    },
  );

  it('checks every address a key is limited to', async () => {
    const key = (ipWhitelist: string) => parse(CreateApiKeyDto, { keyName: 'ci', ipWhitelist });
    await expect(key('1.2.3.4, 2001:db8::/32')).resolves.toBeDefined();
    await expect(key('')).resolves.toBeDefined();
    // One wrong separator and no address would ever match: every call would get 403.
    await expect(key('1.2.3.4; 5.6.7.8')).rejects.toBeInstanceOf(BadRequestException);
    await expect(key('1.2.3.4, 5.6.7')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('fills in defaults when creating, never when updating', async () => {
    expect(await parse(CreateApiKeyDto, { keyName: 'ci' })).toMatchObject({
      allowedApis: [],
      rateLimitPerMinute: 60,
    });
    expect(await parse(UpdateApiKeyDto, { keyName: 'ci' })).toEqual({ keyName: 'ci' });
  });

  it('takes null only where it means "none"', async () => {
    expect(await parse(UpdateApiKeyDto, { expiresAt: null })).toEqual({ expiresAt: null });
    for (const [type, body] of [
      [UpdateApiKeyDto, { rateLimitPerMinute: null }],
      [UpdateApiKeyDto, { keyName: null }],
      [UpdateUpstreamApiDto, { name: null }],
      [UpdateUpstreamApiDto, { isActive: null }],
      [CreateApiKeyDto, { keyName: 'ci', rateLimitPerMinute: null }],
    ] as Array<[Type<object>, unknown]>)
      await expect(parse(type, body)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses a character PostgreSQL cannot store', async () => {
    await expect(parse(CreateApiKeyDto, { keyName: 'a\0b' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      pipe.transform('x\0', { type: 'param', metatype: String } as ArgumentMetadata),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
