import { operations } from '../api/schema';

type AuditAction = NonNullable<
  NonNullable<operations['AuditLogsController_list']['parameters']['query']>['action']
>;

/** What the audit log can be filtered by. A code the API adds or drops fails the build here. */
const CODES: Record<AuditAction, true> = {
  API_KEY_CREATED: true,
  API_KEY_PAUSED: true,
  API_KEY_RESUMED: true,
  API_KEY_REVOKED: true,
  COUPON_CREATED: true,
  COUPON_DELETED: true,
  ENDPOINT_POLICY_CREATED: true,
  ENDPOINT_POLICY_DELETED: true,
  ENDPOINT_POLICY_PAUSED: true,
  ENDPOINT_POLICY_RESUMED: true,
  FIREWALL_RULE_CREATED: true,
  FIREWALL_RULE_DELETED: true,
  FIREWALL_RULE_PAUSED: true,
  FIREWALL_RULE_RESUMED: true,
  FIRST_ADMIN_PROVISIONED: true,
  INVITATION_ACCEPTED: true,
  INVOICE_ISSUED: true,
  LOGIN: true,
  MEMBER_INVITED: true,
  MEMBER_REMOVED: true,
  MEMBER_ROLE_CHANGED: true,
  ORG_CREATED: true,
  PASSWORD_CHANGED: true,
  PASSWORD_RESET: true,
  PRODUCT_CREATED: true,
  PRODUCT_DELETED: true,
  PRODUCT_UPDATED: true,
  REGISTER: true,
  SUBSCRIPTION_CANCELLED: true,
  SUBSCRIPTION_CREATED: true,
  UPSTREAM_CREATED: true,
  UPSTREAM_DELETED: true,
  UPSTREAM_UPDATED: true,
  USER_LOCKED: true,
  USER_UNLOCKED: true,
  WEBHOOK_CREATED: true,
  WEBHOOK_DELETED: true,
  WEBHOOK_REPLAY: true,
  WEBHOOK_SECRET_ROTATED: true,
};

export const AUDIT_ACTIONS = Object.keys(CODES) as AuditAction[];
