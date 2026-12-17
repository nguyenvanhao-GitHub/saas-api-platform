# Deploying the demo on a VPS

One Linux server runs the whole platform with Docker Compose. Caddy sits in front,
gets Let's Encrypt certificates for two hostnames, and is the only container that
publishes ports.

```text
                    ┌──────────── VPS (docker-compose.prod.yml) ─────────────┐
https://app.example.com ──► caddy ──► /api, /gw, /docs, /socket.io ─► backend ─► postgres
                    │            └──► everything else ─────────────► frontend   redis
https://example.com ─────► caddy ──► portal (Next.js) ──► backend       mongo
                    │                                    sample-upstream (demo API)
                    └─────────────────────────────────────────────────────────┘
```

## What you need

- A VPS with Ubuntu 22.04 or 24.04, **4 GB RAM** (or 2 GB plus a 4 GB swap file: the
  Angular and Next.js builds run on the server and need the memory).
- A domain with two DNS `A` records pointing at the server, for example
  `app.example.com` (console and API) and `example.com` (public site).
- Ports 80 and 443 open. Caddy needs port 80 to obtain certificates.

## First deployment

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
nano deploy/.env.prod            # domains, e-mail, and every secret (openssl rand -base64 48)

# 3. Build and start (the backend applies migrations on start)
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod up -d --build

# 4. Demo data: three accounts, the "acme" organization, sample APIs, plans
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod \
  exec backend npm run prisma:seed:prod
```

The seed prints a demo API key once. Keep it if you want to show a gateway call in the
README.

Check that everything answers:

```bash
curl -fsS https://app.example.com/api/v1/health
curl -fsS https://app.example.com/api/v1/public/status
curl -fsS https://example.com > /dev/null && echo portal ok
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod ps
```

## Demo accounts

Publish **only the viewer account** (read-only member of `acme`). The admin and owner
passwords come from `SEED_ADMIN_PASSWORD` and `SEED_DEV_PASSWORD`, and the seed refuses
to run in production without them.

Anyone can sign up on a public demo and anyone can change the viewer's password.
Running the seed again resets the three demo passwords, so a nightly cron keeps the
demo usable:

```bash
crontab -e
# every night at 03:00
0 3 * * * cd ~/saas-api-platform && docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod exec -T backend npm run prisma:seed:prod > /dev/null 2>&1
```

## Updates

By hand:

```bash
cd ~/saas-api-platform
git pull
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod up -d --build --remove-orphans
docker image prune -f
```

Automatically from GitHub Actions: the `deploy` job in `.github/workflows/ci-cd.yml`
does the same over SSH after every push to `main`, once all tests pass. Turn it on in the
repository settings:

| Where | Name | Value |
|---|---|---|
| Settings → Secrets and variables → Actions → Secrets | `VPS_HOST` | server IP or hostname |
| | `VPS_USER` | the Linux user that owns `~/saas-api-platform` |
| | `VPS_SSH_KEY` | a private key whose public half is in that user's `~/.ssh/authorized_keys` |
| Settings → Secrets and variables → Actions → Variables | `ENABLE_DEPLOY` | `true` |

Use a key made for this purpose only (`ssh-keygen -t ed25519 -f deploy_key`), not your
personal one.

Migrations that rewrite data run on the next start of the backend. Take a backup first
(see below) when an update brings one, such as
`20261217000000_billing_belongs_to_organization`, which moves plans, invoices, payments,
webhooks and alert rules from users to their organization
([ADR 0006](adr/0006-billing-belongs-to-the-organization.md)). It cannot be undone except
by restoring that backup.

## Backups

PostgreSQL holds everything that matters (accounts, organizations, keys, invoices).

```bash
mkdir -p ~/backups
# every night at 02:30, keep 14 days
30 2 * * * docker compose -f ~/saas-api-platform/docker-compose.prod.yml --env-file ~/saas-api-platform/deploy/.env.prod exec -T postgres pg_dump -U postgres saas_api_platform | gzip > ~/backups/db-$(date +\%F).sql.gz && find ~/backups -name 'db-*.sql.gz' -mtime +14 -delete
```

Restore into an empty database:

```bash
gunzip -c ~/backups/db-2026-12-17.sql.gz | docker compose -f docker-compose.prod.yml \
  --env-file deploy/.env.prod exec -T postgres psql -U postgres saas_api_platform
```

## Troubleshooting

| Symptom | Look at |
|---|---|
| Browser shows a certificate error | `docker compose ... logs caddy`: DNS not pointing at the server yet, or port 80 closed |
| Console loads but login fails | `docker compose ... logs backend`: an invalid variable stops the API at boot and names it |
| `502` from Caddy | the target container is still building or crashed: `docker compose ... ps` |
| Build killed on a small server | not enough memory: add the swap file above |
| Status page says "degraded" | `mongo` is down or still starting; the gateway keeps working without it |

## Security notes

- Only Caddy publishes ports; PostgreSQL, Redis and MongoDB are not reachable from outside.
- Caddy replaces any `X-Forwarded-For` header sent by clients with the real address
  (`TRUST_PROXY_HOPS=1`), so the gateway's IP firewall cannot be fooled.
- `deploy/.env.prod` is git-ignored. Rotate `JWT_SECRET` to sign everyone out.
- With `NODE_ENV=production` the refresh cookie is `Secure`, webhooks must use HTTPS, and
  the API refuses to start with the development secrets.
