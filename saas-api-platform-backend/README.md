# SaaS API Platform Backend

API gateway, usage-based billing and observability in one **NestJS 10** process (TypeScript,
Prisma 6 with PostgreSQL, Redis through `ioredis`, Socket.IO). MongoDB is optional and stores
detailed gateway logs. What the platform does is described in the [root README](../README.md).

## Local setup

Needs Node 22, PostgreSQL 16 and Redis 7. `docker compose up -d` in the root folder starts the
whole platform instead.

```bash
cp .env.example .env
npm ci
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed      # demo accounts and data, never in production
npm run start:dev        # http://localhost:3000, Swagger UI at /docs
```

After a change to `prisma/schema.prisma`, create the migration with `npm run prisma:migrate`. Do
not use `prisma db push`: the schema has parts that exist only in the migrations, such as unique
indexes over some of the rows.

## Checks

```bash
npm run lint && npm run format:check && npm run typecheck
npm test                 # unit tests
npm run test:e2e         # against a real PostgreSQL and Redis; empties its test database
npm run build
```

`test:e2e` needs the test services of the root folder:
`docker compose -f docker-compose.test.yml up -d --wait`. See the
[test guide](../docs/PILOT_RUNBOOK.md).

After a change to a route or an answer, run `npm run openapi:export`. It writes
`contracts/openapi.json`, from which the console and the portal generate their types
(`npm run gen:api` in each).

## Structure

```text
src/
├── config/        environment variables, checked at the start
├── modules/       identity, gateway, billing, webhooks, support, observability, health
│   └── <module>/  domain (rules), application (services), infrastructure, presentation (HTTP)
├── operations/    commands for the operator, such as admin-access.ts
├── shared/        what several modules use: errors, translations, Prisma, Redis, permissions
└── main.ts
prisma/            schema, migrations, seed
test/              HTTP tests
```

## Operation

Every variable is in [.env.example](.env.example); the process stops at the start and names an
invalid one. For production see the [VPS guide](../docs/deploy-vps.md) and
[email and administrator access](../docs/EMAIL_AND_ACCESS.md).
