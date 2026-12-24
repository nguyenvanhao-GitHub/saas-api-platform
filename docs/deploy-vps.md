# Single-host VPS deployment template

**Local pilot only.** Keep `ENABLE_DEPLOY` off and read the [release gates](PRODUCTION_READINESS.md)
before any staging or public deployment. This template disables payments and the sample APIs.
Use synthetic data only.

One Linux server runs the whole platform with Docker Compose. Caddy sits in front,
gets Let's Encrypt certificates for two hostnames, and is the only container that
publishes ports.

```text
                    ┌──────────── VPS (docker-compose.prod.yml) ─────────────┐
https://app.example.com ──► caddy ──► /api, /gw, /docs, /socket.io ─► backend ─► postgres
                    │            └──► everything else ─────────────► frontend   redis
https://example.com ─────► caddy ──► portal (Next.js) ──► backend       redis-cache
                    └────────────────────────────────────────────────── mongo (optional) ┘
```

`redis` holds sessions, revoked tokens and rate limits and never drops a key. `redis-cache`
only holds cached upstream answers and may drop them at any time.

- [What you need](#what-you-need)
- [Settings and secrets](#settings-and-secrets)
- [First installation](#first-installation)
- [Release images from CI](#release-images-from-ci)
- [Release, change a setting, roll back](#release-change-a-setting-roll-back)
- [Backups](#backups)
- [Watching the server](#watching-the-server)
- [Data retention](#data-retention)
- [Troubleshooting](#troubleshooting)
- [Security notes](#security-notes)

## What you need

- A VPS with Ubuntu 22.04 or 24.04 and **4 GB RAM**. The memory limits in the Compose file add
  up to 3.6 GB. Building the images on the server needs 4 GB of swap on top; images from CI
  need none.
- A processor with AVX for MongoDB. If `grep -c avx /proc/cpuinfo` prints 0, run
  [without MongoDB](#running-without-mongodb).
- Two DNS `A` records pointing at the server, for example `app.example.com` (console and API)
  and `example.com` (public site). Do not add `AAAA` records: the Compose network has no
  IPv6, so all IPv6 visitors would appear under one address, and the limits and firewall
  rules per address would treat them as one person.
- Ports 80 and 443 open. Caddy needs port 80 to obtain certificates.
- An email account for sending: Gmail with an app password, or any SMTP server.
- Storage outside this server for the backups: an S3 bucket, or anything else restic supports.

Browsers remember for a year that both hostnames use HTTPS only (HSTS), and for the console's
hostname also its subdomains.

## Settings and secrets

`deploy/.env.prod` holds every setting; [the example](../deploy/.env.prod.example) explains each
one. The file must be readable by its owner only (`chmod 600`), otherwise `release.mjs` stops.
It also stops when a secret is missing, too short, used twice or still the example value, and
names the setting without showing it.

Generate each of these separately with `openssl rand -hex 32`: `POSTGRES_PASSWORD`,
`RUNTIME_DB_PASSWORD`, `REDIS_PASSWORD`, `REDIS_CACHE_PASSWORD`, `JWT_SECRET`,
`PAYMENT_WEBHOOK_SECRET`, `DATA_ENCRYPTION_KEY`, `MAIL_TOKEN_SECRET`, and with MongoDB also
`MONGO_ROOT_PASSWORD` and `MONGO_APP_PASSWORD`.

**Email is required in practice.** With `MAIL_PROVIDER=disabled` nobody can confirm an address,
so new accounts cannot change anything and there can be no administrator. `release.mjs` prints
a warning. See [email and administrator access](EMAIL_AND_ACCESS.md#cấu-hình-máy-chủ-và-theo-dõi).

**Keep a copy of these outside the server**, for example in a password manager. A backup of the
database does not contain them:

| Setting | Without it |
|---|---|
| `DATA_ENCRYPTION_KEY` | the webhook signing secrets in the database cannot be read, and every customer has to create a new one |
| `ADMIN_TOTP_SECRETS` | no administrator can sign in until each one gets a new key |
| `MAIL_TOKEN_SECRET` | codes that were just requested never arrive |
| `RESTIC_PASSWORD` (in `deploy/.env.backup`) | no backup can be read |

Do not store `DATA_ENCRYPTION_KEY` in the same place as the backups: together they reveal the
signing secrets.

**`INVOICING_ENABLED`** is `false` in the example, and then no invoice can be issued, not even by
hand. With `true` the backend issues the invoices of a month by itself, starting 20 minutes after
the month ends (UTC). Leave it off until prices, taxes and the legal invoice are approved.

**Rotating a password.** A new value in the file changes the Redis passwords, but not the ones
stored inside PostgreSQL and MongoDB: change those first with `\password` in psql or
`db.changeUserPassword` in mongosh. A new `REDIS_PASSWORD` restarts Redis and the backend, so
choose a quiet moment.

### Running without MongoDB

MongoDB only stores detailed gateway logs. Without it the gateway, billing and all pages keep
working. Leave `COMPOSE_PROFILES`, `MONGO_ROOT_PASSWORD` and `MONGO_APP_PASSWORD` empty. If it ran
before, remove the old container once; its data stays in the volume:

```bash
docker rm --force saas-production-mongo-1
```

## First installation

```bash
# 1. Docker, a firewall, and Node 22 or 24. Not with nvm: the systemd jobs look for
#    node in /usr/bin.
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER && newgrp docker
sudo ufw allow OpenSSH && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw --force enable
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs

# Only if the images are built on this server: swap for the builds
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# 2. Code and configuration
git clone https://github.com/nguyenvanhao-GitHub/saas-api-platform.git ~/saas-api-platform
cd ~/saas-api-platform
cp deploy/.env.prod.example deploy/.env.prod
chmod 600 deploy/.env.prod
nano deploy/.env.prod            # host names, email, and every secret

# 3. The login that the backend uses, on an empty database
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod up -d --wait postgres
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod exec postgres psql -U postgres -d saas_api_platform
# At the psql prompt, run these three lines without the comment marker.
# CREATE ROLE saas_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
# \password saas_runtime
# \q
```

Enter the value of `RUNTIME_DB_PASSWORD` at the password prompt. Never paste a password into SQL
or a command line. On an existing database, check the role and what it owns instead of creating
it. Use a database that belongs to this platform alone: the migration job grants the role access
to every application table in `public`.

Then start the platform. **With approved images** (see the next section):

```bash
node deploy/release.mjs --apply <commit SHA>
```

**For a rehearsal** with synthetic data the images can also be built on the server. Never run
this command after a release: it replaces the approved images with a local build.

```bash
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod up -d --build --wait
```

The migration job runs before the backend starts and grants the rights again after each
migration. Check both domains:

```bash
curl -fsS https://app.example.com/api/v1/health
curl -fsS https://app.example.com/api/v1/public/status
curl -fsS https://example.com > /dev/null && echo portal ok
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod ps
```

Afterwards:

1. Register the first account in the console and confirm its address, then make it an
   administrator: [first administrator](EMAIL_AND_ACCESS.md#cấp-và-thu-hồi-quyền-quản-trị-viên-nền-tảng).
2. Set up the [backups](#backups) and [watching the server](#watching-the-server).

Never run the demo seed on this stack.

The containers and volumes belong to the Compose project `saas-production`. A rehearsal from
before this name existed used the name of the folder; stop it first with
`docker compose -p saas-api-platform -f docker-compose.prod.yml --env-file deploy/.env.prod down`.
Its data stays in volumes named `saas-api-platform_…` and is not taken over.

### Checking the template without a server

`node deploy/check-production.mjs` validates the example configuration. With `--drill` and a
backend image on the machine it also starts separate PostgreSQL, MongoDB and Redis containers and
checks credentials, migrations and rights. The [runtime drill](../deploy/drill-runtime.cjs) then
goes through administrator enrollment, token revocation and a lost device, without sending email.
Set `DRILL_BACKEND_IMAGE` to test another local image. The drill uses random passwords, publishes
no ports and removes only its own project.

## Release images from CI

Every push to `main` that passes all tests builds the console, portal and backend images,
pushes them to the GitHub registry and uploads a manifest with the exact digest of all seven
images. For this set these repository **variables** (Settings → Secrets and variables → Actions →
Variables). They are built into the console and the portal, so they must equal the values in
`deploy/.env.prod`:

| Variable | Value |
|---|---|
| `APP_DOMAIN` | `app.example.com` |
| `SITE_DOMAIN` | `example.com` |
| `PROMO_CODE` | optional: a coupon that exists, offered on the pricing page |
| `SUPPORT_EMAIL` | optional: address for questions, shown on the public site |

The server needs read access to the registry once. Create a GitHub token (classic) with
only `read:packages` and enter it at the password prompt:

```bash
docker login ghcr.io --username <your GitHub name>
```

To approve a release, open the workflow run, download the artifact `release-manifest` and check
the commit. A digest fixes the bytes of an image but does not say who built it, so take it only
from your own workflow run. Put the file on the server:

```bash
ssh deploy@<server> mkdir -p saas-api-platform/deploy/approved
scp <commit SHA>.json deploy@<server>:saas-api-platform/deploy/approved/
```

The manifest holds the full `sha` and an `images` object with `backend`, `frontend`, `portal`,
`postgres`, `redis`, `mongo` and `caddy`. `mongo` may be missing on a server without MongoDB.
The migration job uses the backend image, and both Redis containers use the same image.

### Automatic deployment

Reserved for a future approved deployment. The job waits for the approval of the GitHub
environment `production` (Settings → Environments, with required reviewers). Put the manifest on
the server **before** you approve, otherwise the job stops.

| Where | Name | Value |
|---|---|---|
| Secrets | `VPS_HOST` | server IP or hostname |
| | `VPS_USER` | the Linux user that owns `~/saas-api-platform` |
| | `VPS_SSH_KEY` | a private key whose public half is in that user's `~/.ssh/authorized_keys` |
| | `VPS_FINGERPRINT` | the server's own key, so that nobody can pose as the server |
| Variables | `ENABLE_DEPLOY` | `true` |

Use a key made for this purpose only (`ssh-keygen -t ed25519 -f deploy_key`). Read the
fingerprint on the server itself:

```bash
ssh-keygen -l -f /etc/ssh/ssh_host_ed25519_key.pub | cut -d ' ' -f2
```

A server has several such keys. If the job reports a mismatch, it was offered another one: use the
fingerprint of `ssh_host_ecdsa_key.pub` instead.

## Release, change a setting, roll back

**Release.** Back up first when the release brings a migration.

```bash
cd ~/saas-api-platform
sudo systemctl start saas-backup.service     # waits, and fails if the backup failed
git fetch origin && git switch --detach <commit SHA>
node deploy/release.mjs --check <commit SHA> # settings, manifest and Compose file; starts nothing
node deploy/release.mjs --apply <commit SHA>
```

`--apply` pulls the images, runs the migrations, waits until all containers are healthy, reloads
Caddy and asks the three applications for a page. Requests wait up to 45 seconds while the backend
restarts. Then check the public addresses with
`node deploy/check-stack.mjs https://app.example.com https://example.com`, and sign in once.

**Change a setting.** Edit `deploy/.env.prod` and apply the running release again. This is also the
way to add an administrator's TOTP key:

```bash
node deploy/release.mjs --apply "$(git rev-parse HEAD)"
```

Never use `docker compose up` on its own for this: it does not know the approved images. `HEAD` is
the running release unless the last one failed.

**Roll back the applications.** This starts the backend, console and portal of an earlier release.
It never undoes a migration and does not touch the databases or Caddy. First check that
the earlier release works with the current database, then add
`"rollbackCompatibleWith": "<running SHA>"` to its manifest:

```bash
CURRENT_RELEASE_SHA=<running SHA> node deploy/release.mjs --rollback-app <earlier SHA>
```

If the earlier release does not fit the database, restore a backup instead.

**Migrations that need a backup.** These change existing rows and cannot be undone except by
restoring a backup:

| Migration | Changes |
|---|---|
| `20261217000000_billing_belongs_to_organization` | moves plans, invoices, payments, webhooks and alert rules from users to their organization ([ADR 0006](adr/0006-billing-belongs-to-the-organization.md)) |
| `20261223000000_billing_terms_and_history` | stores the price and limits of each plan with the purchase, and keeps one row per purchase |
| `20261223010000_webhook_delivery` | marks webhook events that were given up, and deletes the open ones of deleted endpoints |
| `20261223020000_support_ticket_organization` | assigns support tickets to organizations |
| `20261223030000_organization_status` | adds the suspension of organizations, and removes alert rules of people who left |

**Remove old images.** Nothing does this by itself, and a full disk stops PostgreSQL. This keeps
the images of the three newest manifests; Docker refuses to remove one that is in use:

```bash
ls -t deploy/approved/*.json | head -n 3 | xargs cat | grep -o 'ghcr\.io/[^"]*' > /tmp/keep &&
docker image ls --digests --format '{{.Repository}}@{{.Digest}}' | grep '^ghcr\.io/' |
  sort -u | grep -vxFf /tmp/keep | xargs -r docker image rm
```

Do not use `docker image prune` for this. It also removes the images of earlier releases, because
they have no tag. They would have to be downloaded again for a rollback.

## Backups

[backup.mjs](../deploy/backup.mjs) runs every six hours. It dumps PostgreSQL, checks that the dump
is complete, and stores it encrypted outside the server with [restic](https://restic.net). It keeps
every copy for two days, then one a day for 14 days, one a week for 8 weeks and one a month for
12 months. [restore-check.mjs](../deploy/restore-check.mjs) runs every Sunday. It restores the newest
copy into a throwaway PostgreSQL without a network, compares the number of rows of every table with
the original, and runs [check-pilot.sql](../deploy/check-pilot.sql).

A failure can cost **up to six hours of data**. Less than that needs PostgreSQL WAL archiving,
which is not set up here. Redis and MongoDB are not backed up: after a restore everyone signs in
again, and detailed gateway logs are lost.

### Set up

```bash
cd ~/saas-api-platform
sudo apt-get install -y restic
cp deploy/.env.backup.example deploy/.env.backup
chmod 600 deploy/.env.backup
nano deploy/.env.backup          # storage, password, and where alerts go

# Create the repository. The parentheses keep the secrets out of your shell.
( set -a; . deploy/.env.backup; restic init )

# Install the jobs for this user and this folder.
for unit in deploy/systemd/saas-*; do
  sed "s|^User=deploy|User=$USER|; s|/home/deploy/saas-api-platform|$PWD|" "$unit" |
    sudo tee "/etc/systemd/system/$(basename "$unit")" > /dev/null
done
sudo systemctl daemon-reload
sudo systemctl enable --now saas-watch.timer saas-backup.timer saas-restore-check.timer
```

Copy `RESTIC_PASSWORD` to a place outside the server now. If the storage can, forbid deleting for
some time (S3 object lock or versioning): someone who takes over the server can otherwise delete
the backups too.

Run both jobs once by hand. `systemctl start` waits for the end and reports a failure:

```bash
sudo systemctl start saas-backup.service && sudo systemctl start saas-restore-check.service
journalctl -u saas-backup -u saas-restore-check --since today
systemctl list-timers 'saas-*'
( set -a; . deploy/.env.backup; restic snapshots )
```

The dump and the restored copy lie on the server's disk for a short time, so keep about twice
the size of the database free. If restic reports a lock although no job is running,
`restic unlock` removes it.

Repeat the `for` loop and `daemon-reload` when a release changes a file in `deploy/systemd`.

### Restore

On a new server, follow [First installation](#first-installation) up to and including step 3, with
the copies of `deploy/.env.prod` and `deploy/.env.backup` that you kept. Check out the release that
ran when the backup was made, or a newer one. To go back to an older copy, use its ID from
`restic snapshots` instead of `latest`.

```bash
production() { docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod "$@"; }
( set -a; . deploy/.env.backup; restic restore latest --tag saas-database --target ~/restore )
dump=$(find ~/restore -name database.dump)

production exec -T postgres pg_restore -U postgres -d saas_api_platform \
  --exit-on-error --single-transaction < "$dump"
for file in runtime-grants check-pilot; do
  production exec -T postgres psql -X -v ON_ERROR_STOP=1 -U postgres -d saas_api_platform \
    < deploy/$file.sql
done
node deploy/release.mjs --apply <commit SHA>
rm -r ~/restore
```

On the same server, put the damaged database aside before the commands above. Nothing may use it at
that moment. Empty Redis as well, because it remembers sessions and keys that the restored database
may not know:

```bash
production() { docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod "$@"; }
sudo systemctl stop saas-watch.timer saas-backup.timer
production stop backend
production exec -T postgres psql -U postgres -d postgres \
  -c 'ALTER DATABASE saas_api_platform RENAME TO saas_api_platform_damaged' \
  -c 'CREATE DATABASE saas_api_platform'
production exec -T redis sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli FLUSHALL'
```

Start the two timers again afterwards.

After a restore:

- Webhooks that were waiting when the backup was made are sent again. Receivers recognise them by
  their event ID.
- Everything after the backup is missing: compare invoices and payments with the bank statement
  before you issue or confirm anything.
- [check-operations.sql](../deploy/check-operations.sql) lists work that waits for somebody.
  `check-pilot.sql` looks only at whether the numbers agree, so it also holds on a restored copy.

The [local recovery drill](PILOT_RUNBOOK.md) does the same with synthetic data on a development
machine. Before the platform holds customer data, name the person responsible, agree on how much
data and time a failure may cost, and rehearse this section once on a second server.

## Watching the server

[watch.mjs](../deploy/watch.mjs) runs every minute and posts to `ALERT_WEBHOOK_URL`, an incoming
webhook of Slack, Mattermost, Google Chat or Discord. The timers above include it. The first message
says that no backup has succeeded yet, which also proves that the alerts arrive.

| Check | Alert |
|---|---|
| `/api/v1/health` over the public address | fails three times in a row (urgent) |
| Certificates of both hostnames | less than 14 days left |
| Disk | over 80 % full, urgent over 90 % |
| Containers | restarting or unhealthy (urgent) |
| Docker or PostgreSQL | does not answer (urgent) |
| Last good backup and restore check | older than 8 hours and 8 days, or none yet |
| Calls to the gateway | still open after 25 minutes, which blocks the invoices of that month |
| Webhook events | due for more than 5 minutes. Events of a paused endpoint do not count |
| Emails | given up, or overdue |

It sends one message when a problem starts or becomes urgent, a reminder every four hours, and one
when the problem has been gone for five minutes. Read the full output with
`journalctl -u saas-watch --since today`.

**A server that is down cannot report itself.** Also set up an uptime check from outside, at any
such service, for `https://app.example.com/api/v1/health` and `https://example.com`. For the backups,
`BACKUP_PING_URL` and `RESTORE_PING_URL` do the same: the service behind them raises the alarm when
a call stays away.

`/api/v1/health` answers 503 when PostgreSQL or Redis is down. The public status page
(`https://example.com/en/status`) then shows the gateway as down. It lists MongoDB only if it is
configured.

## Data retention

Every night at 03:17 (Asia/Ho_Chi_Minh) the backend deletes request traces, webhook delivery
logs and finished or abandoned webhook events older than `LOG_RETENTION_DAYS`, and
notifications older than `NOTIFICATION_RETENTION_DAYS`. Set both in `deploy/.env.prod`; the
defaults are 30 and 90 days, the minimum is 30 because the dashboards count the last 30 days.
MongoDB deletes its gateway logs after `LOG_RETENTION_DAYS` as well.
Usage events, invoices, payments and audit logs are never deleted. On a database that already
holds older rows, the first night removes them: take a backup first if you still need them.

## Troubleshooting

`docker compose …` stands for
`docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod`.

| Symptom | Look at |
|---|---|
| `Release halted: Correct deploy/.env.prod first` | the settings it names |
| `Release halted: … deploy/approved/….json` not found | the manifest of this commit is not on the server yet |
| Browser shows a certificate error | `docker compose … logs caddy`: DNS does not point at the server yet, or port 80 is closed |
| Console loads but login fails | `docker compose … logs backend`: an invalid setting stops the API at the start, and the log names it |
| Nobody receives a code by email | `docker compose … logs backend`: `MAIL_PROVIDER is disabled`, or the mail server refuses the login |
| `502` after 45 seconds | the backend does not start: `docker compose … ps` and its logs |
| A container restarts again and again | `docker inspect <container>`: `OOMKilled: true` means that it reached its memory limit |
| `mongo` restarts at once, exit code 132 | the processor has no AVX: run [without MongoDB](#running-without-mongodb) |
| Build killed on the server | not enough memory: add the swap file above, or use the images from CI |
| Status page says "degraded" | `mongo` is down or still starting; the gateway keeps working without it |

## Security notes

- Only Caddy publishes ports; PostgreSQL, Redis and MongoDB are not reachable from outside.
- Caddy ([Caddyfile](../deploy/caddy/Caddyfile)) replaces any `X-Forwarded-For` header sent by
  clients with the real address (`TRUST_PROXY_HOPS=1`), so the gateway's IP firewall cannot be
  fooled.
- `deploy/.env.prod` and `deploy/.env.backup` are git-ignored and readable by their owner only.
  Everyone in the `docker` group can read every secret, so nobody else should have an account
  on this server.
- A new `JWT_SECRET` alone does not end refresh sessions.
- With `NODE_ENV=production` the refresh cookie is `Secure`, webhooks must use HTTPS, and
  the API refuses to start with development or example secrets.
