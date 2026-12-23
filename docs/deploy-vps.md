# Single-host VPS deployment template

**Local pilot only.** Keep ENABLE_DEPLOY disabled. Read the [release gates](PRODUCTION_READINESS.md) before staging or external deployment. This template disables payments and sample APIs. Gmail delivery requires explicit server secrets. Provision administrator TOTP keys and complete the privileged account bootstrap before granting access. See [email and administrator access](EMAIL_AND_ACCESS.md). Use synthetic data only.

One Linux server runs the whole platform with Docker Compose. Caddy sits in front,
gets Let's Encrypt certificates for two hostnames, and is the only container that
publishes ports.

```text
                    ┌──────────── VPS (docker-compose.prod.yml) ─────────────┐
https://app.example.com ──► caddy ──► /api, /gw, /docs, /socket.io ─► backend ─► postgres
                    │            └──► everything else ─────────────► frontend   redis
https://example.com ─────► caddy ──► portal (Next.js) ──► backend       mongo
                    └─────────────────────────────────────────────────────────┘
```

## What you need

- A VPS with Ubuntu 22.04 or 24.04, **4 GB RAM** (or 2 GB plus a 4 GB swap file: the
  Angular and Next.js builds run on the server and need the memory).
- A domain with two DNS `A` records pointing at the server, for example
  `app.example.com` (console and API) and `example.com` (public site).
- Ports 80 and 443 open. Caddy needs port 80 to obtain certificates.

## Service credentials

Generate independent random hexadecimal values for POSTGRES_PASSWORD, RUNTIME_DB_PASSWORD, REDIS_PASSWORD, MONGO_ROOT_PASSWORD, MONGO_APP_PASSWORD, JWT_SECRET, PAYMENT_WEBHOOK_SECRET and DATA_ENCRYPTION_KEY (exactly 64 hexadecimal characters). Use at least 32 random bytes for each. Avoid printing the rendered environment. Keep a restricted copy in the deployment secret store.

[Mongo initialization](../deploy/mongo-init.js) creates the telemetry account on an empty volume. For existing volumes, first back up and verify current users. Provision or rotate the telemetry account on the existing database using authenticated administrator access before switching the application URI. Merely changing the initialization variables does not rotate existing passwords. Schedule a maintenance window to rotate Redis credentials and reconnect the API. Confirm readiness, telemetry writes, webhook delivery and revocation before reopening traffic.

Validate the example with `node deploy/check-production.mjs`. With a local development backend image running, add `--drill` to provision separate ephemeral PostgreSQL, MongoDB and Redis instances and check credentials, migration and permissions. The [runtime drill](../deploy/drill-runtime.cjs) uses the compiled API on the isolated data network. It creates a synthetic verified fixture and exercises administrator enrollment, token revocation and device replacement with no mail delivery. Set DRILL_BACKEND_IMAGE to a trusted local image tag to test a candidate before updating localhost. The drill uses random passwords, does not publish ports and only removes its own temporary project.

## First rehearsal with synthetic staging data

```bash
# 1. Docker and a firewall
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER && newgrp docker
sudo ufw allow OpenSSH && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw --force enable

# Optional on a 2 GB server: swap for the builds
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# 2. Code and configuration
git clone https://github.com/nguyenvanhao-GitHub/saas-api-platform.git ~/saas-api-platform
cd ~/saas-api-platform
cp deploy/.env.prod.example deploy/.env.prod
nano deploy/.env.prod            # domains, e-mail, and every secret (openssl rand -hex 32)

# 3. On a fresh database, provision the dedicated login interactively.
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod up -d --wait postgres
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod exec postgres psql -U postgres -d saas_api_platform
# At the psql prompt, run these three lines without the comment marker.
# CREATE ROLE saas_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
# \password saas_runtime
# \q

# 4. The one-shot migrate service applies migrations and assigns runtime privileges.
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod up -d --build
```

Use independent, URL-safe hexadecimal database passwords. Enter the value assigned to RUNTIME_DB_PASSWORD at the password prompt. Never paste passwords into SQL, shell history or CI output. For an existing database, back it up, check the existing role and its ownership first and skip CREATE ROLE if already provisioned. Use a database dedicated to this service. The permissions script grants data access to application tables in public. Keep unrelated tables in separate databases. Check the migrate service exit code before starting any rollout. See [first administrator setup](EMAIL_AND_ACCESS.md#khởi-tạo-quản-trị-viên-đầu-tiên).

Never run the demo seed on this stack. Verify both domains after startup.


```bash
curl -fsS https://app.example.com/api/v1/health
curl -fsS https://app.example.com/api/v1/public/status
curl -fsS https://example.com > /dev/null && echo portal ok
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod ps
```

## Updates

The optional GitHub Actions job fetches the tested SHA, switches to a detached checkout, reads an approved manifest and starts the pinned images. Keep the previous SHA, manifest and image digests for recovery. Test rollback against a restored copy before using a new migration. A manual release should follow the same steps in [.github/workflows/ci-cd.yml](../.github/workflows/ci-cd.yml).

The following settings are reserved for a future approved deployment.

| Where | Name | Value |
|---|---|---|
| Settings → Secrets and variables → Actions → Secrets | `VPS_HOST` | server IP or hostname |
| | `VPS_USER` | the Linux user that owns `~/saas-api-platform` |
| | `VPS_SSH_KEY` | a private key whose public half is in that user's `~/.ssh/authorized_keys` |
| Settings → Secrets and variables → Actions → Variables | `ENABLE_DEPLOY` | `true` |

Use a key made for this purpose only (`ssh-keygen -t ed25519 -f deploy_key`), not your
personal one.

The migration service applies pending migrations before the backend starts. Take a backup first
(see below) when an update brings one, such as
`20261217000000_billing_belongs_to_organization`, which moves plans, invoices, payments,
webhooks and alert rules from users to their organization
([ADR 0006](adr/0006-billing-belongs-to-the-organization.md)). It cannot be undone except
by restoring that backup.

## Data retention

Every night at 03:17 (Asia/Ho_Chi_Minh) the backend deletes request traces, webhook delivery
logs and finished or abandoned webhook events older than `LOG_RETENTION_DAYS`, and
notifications older than `NOTIFICATION_RETENTION_DAYS`. Set both in `deploy/.env.prod`; the
defaults are 30 and 90 days, the minimum is 30 because the dashboards count the last 30 days.
Usage events, invoices, payments and audit logs are never deleted. On a database that already
holds older rows, the first night removes them: take a backup first if you still need them.

## Backups

The [local recovery drill](PILOT_RUNBOOK.md) restores a synthetic PostgreSQL archive
into a fresh database, checks per-table row counts and runs reconciliation. Never use
the test runner on a shared database.

Before receiving customer data, assign an operator and agree on recovery objectives.
Schedule encrypted off-host backups with retention, key recovery, PostgreSQL WAL
archiving and alerting on failed or missing jobs. Include MongoDB retention and the
policy for Redis sessions, pending jobs and secrets. A backup on the same VPS cannot
recover a lost host.

Restore into an isolated network with outbound webhooks and payments disabled. Check
migrations, row counts and business data against an independent record. Run the
[read-only SQL checks](../deploy/check-pilot.sql) against the restored copy. Test the
previous and current application versions against that schema, then document recovery
time and the last available transaction. Require explicit approval for a cutover.

## Troubleshooting

| Symptom | Look at |
|---|---|
| Browser shows a certificate error | `docker compose ... logs caddy`: DNS not pointing at the server yet, or port 80 closed |
| Console loads but login fails | `docker compose ... logs backend`: an invalid variable stops the API at boot and names it |
| `502` from Caddy | the target container is starting or crashed: `docker compose ... ps` |
| Build killed on a small server | not enough memory: add the swap file above |
| Status page says "degraded" | `mongo` is down or still starting; the gateway keeps working without it |

## Security notes

- Only Caddy publishes ports; PostgreSQL, Redis and MongoDB are not reachable from outside.
- Caddy replaces any `X-Forwarded-For` header sent by clients with the real address
  (`TRUST_PROXY_HOPS=1`), so the gateway's IP firewall cannot be fooled.
- `deploy/.env.prod` is git-ignored. JWT signing key rotation alone does not revoke refresh sessions.
- With `NODE_ENV=production` the refresh cookie is `Secure`, webhooks must use HTTPS, and
  the API refuses to start with the development secrets.

## Approved release and application rollback

The build-from-source commands above are for synthetic staging rehearsals. For a release install Node 22 or 24 on the operator host, use a protected production environment with required reviewers and keep ENABLE_DEPLOY off until the release gates pass. Build immutable application images once, scan them, record their source commit, and rehearse the same digests on staging. A digest pins the bytes but does not attest their origin.

Store the approval locally at `deploy/approved/<full-commit-sha>.json`, writable only by the release operator. The JSON object must have a lowercase 40-character `sha` and an `images` object with seven keys, `backend`, `frontend`, `portal`, `postgres`, `redis`, `mongo` and `caddy`. Use fully qualified image names ending in @sha256 and a colon followed by the 64 lowercase hex digits of the approved digest. Never put credentials in this file. The migration service uses the backend digest.

1. Verify the checkout, release record, approved migrations, database backup, image provenance and rollback compatibility. Run `node deploy/release.mjs --check SHA` from the project root using the actual SHA. The check renders the merged Compose configuration without starting services.
2. The deployment job invokes `node deploy/release.mjs --apply SHA` on the host for the tested commit. The job does not build images. It checks the three application services after starting the approved versions. Verify public DNS, TLS, the portal, login, socket, and `node deploy/check-stack.mjs https://app.example.com` against the actual origin before admitting traffic.
3. On failure, stop expansion. Review migration status, compatibility with the current database, effect on background jobs and any financial discrepancies. Obtain explicit rollback approval. The approved previous manifest must contain `rollbackCompatibleWith` equal to the full current SHA. Set CURRENT_RELEASE_SHA to the running SHA and run `node deploy/release.mjs --rollback-app PREVIOUS_SHA`. Check the public routes again. This action excludes migrations, database containers and reverse proxy configuration. Handle any incompatible schema as a separate recovery operation.
