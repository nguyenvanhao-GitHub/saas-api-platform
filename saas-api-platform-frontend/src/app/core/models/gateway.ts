import { Schemas } from '../api';

export type ApiKeyItem = Schemas['ApiKeyResponse'];
/** Only the create response carries the plaintext key, exactly once. */
export type CreatedApiKey = Schemas['CreatedApiKeyResponse'];
export type CreateApiKeyDto = Schemas['CreateApiKeyDto'];
export type UpdateApiKeyDto = Schemas['UpdateApiKeyDto'];

export type IpFirewallRule = Schemas['FirewallRuleResponse'];
export type CreateFirewallDto = Schemas['CreateFirewallRuleDto'];

/** A per-path rule on one upstream API; `httpMethod` '*' matches every method. */
export type EndpointPolicy = Schemas['EndpointPolicyResponse'];
export type EndpointPolicyListItem = Schemas['EndpointPolicyListItemResponse'];
export type CreateEndpointPolicyDto = Schemas['CreateEndpointPolicyDto'];
export type MaskPreview = Schemas['MaskPreviewResponse'];

/** A registered backend with its public address, e.g. "/gw/acme/fx-rates". */
export type UpstreamApi = Schemas['UpstreamApiListItemResponse'];
export type UpstreamApiForm = Schemas['CreateUpstreamApiDto'];
export type UsageSummary = Schemas['UsageSummaryResponse'];
