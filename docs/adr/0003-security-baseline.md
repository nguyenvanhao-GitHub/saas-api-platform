# ADR 0003 — Security baseline

- Status: accepted
- Date: 2026-12-15

Problems found while reviewing the original code, and how each is now handled.

| Problem | Fix |
| --- | --- |
| Routes were public unless a developer remembered `@UseGuards` | `JwtAuthGuard` is global; public routes opt out with `@Public()` |
| Refresh tokens (7 days) were accepted as access tokens | JWT strategy rejects tokens whose `type` is not `ACCESS` |
| "Social login" created a session for any email posted to it, without verifying ownership | Endpoint removed until real OAuth is implemented |
| Client IP read from `X-Forwarded-For`, so anyone could spoof it past the CIDR firewall | `req.ip` with `trust proxy` set to the real number of proxies |
| Any user could change the role of any team member by id (IDOR) | Membership and manager role checked; foreign ids answer 404 |
| Any user could move or comment on any support ticket | `ticket:transition` permission; comment ownership check |
| `/payments/webhook` and `/payments/vietqr/callback` marked invoices paid with no authentication | HMAC-SHA256 signature verified in a guard (before validation), idempotent on the bank transaction reference |
| `/invoices/:id/pay` let a customer mark their own invoice paid; card endpoint accepted raw card numbers | Both removed; the demo uses a sandbox endpoint that runs the real settlement path and is disabled when `PAYMENTS_SANDBOX=false` |
| Subscription/invoice responses embedded the full user row, including `passwordHash` | Explicit `select` of public user fields |
| Webhook targets could point at internal addresses (SSRF) | URL validated on save; IP re-checked at connect time to stop DNS rebinding |
| Unhandled errors returned the raw exception message | RFC 7807 responses; internal details are only logged |
| Weak secrets silently defaulted in production | Environment validated with zod at boot; production refuses dev secrets |
| Login response time revealed whether an email was registered | bcrypt compare against a dummy hash when the user does not exist |

## Refresh tokens across browser tabs (2026-12-17)

Refresh tokens rotate on every use, and presenting a consumed token revokes its whole
family (OAuth 2.0 security BCP). Browsers share the refresh cookie between tabs, so two
tabs refreshing at the same moment looked like theft: the second request carried the
token the first had just consumed, and the user was logged out everywhere.

- Consuming a token is an atomic `SET NX` claim, so two concurrent requests cannot both
  mint a successor.
- A consumed token presented again within `JWT_REFRESH_REUSE_GRACE_SECONDS` (default 20)
  gets an access token but no new refresh token, and the family stays alive.
- After that window a replay is still treated as theft and revokes the family.

Trade-off: someone who steals a refresh token and uses it within seconds of the real user
gets one access token (15 minutes) but cannot continue the session, since no refresh
token is issued to them.
