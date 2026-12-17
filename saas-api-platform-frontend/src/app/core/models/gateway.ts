import { Schemas } from '../api';

export type ApiKeyItem = Schemas['ApiKeyResponse'];
/** Only the create response carries the plaintext key, exactly once. */
export type CreatedApiKey = Schemas['CreatedApiKeyResponse'];
export type CreateApiKeyDto = Schemas['CreateApiKeyDto'];

export interface IpFirewallRule {
  id: string;
  ruleType: 'ALLOW' | 'DENY';
  cidrIp: string;
  description?: string;
  isActive: boolean;
  blockedHits: number;
  createdAt: string;
}

export type CreateFirewallDto = Schemas['CreateFirewallRuleDto'];

/** A per-path rule on one upstream API; `httpMethod` '*' matches every method. */
export interface EndpointPolicy {
  id: string;
  upstreamApiId: string;
  upstreamApi?: { slug: string; name: string };
  endpointPath: string;
  httpMethod: string;
  isPiiMaskingEnabled: boolean;
  isActive: boolean;
  createdAt: string;
}

export type CreateEndpointPolicyDto = Schemas['CreateEndpointPolicyDto'];
