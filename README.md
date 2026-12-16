# SaaS API Platform — Enterprise API Gateway, ITSM Support & Metered Billing

<p align="left">
  <img src="https://img.shields.io/badge/Node.js-20-339933?logo=nodedotjs&logoColor=white" alt="Node.js 20" />
  <img src="https://img.shields.io/badge/NestJS-10-E0234E?logo=nestjs&logoColor=white" alt="NestJS 10" />
  <img src="https://img.shields.io/badge/Angular-18-DD0031?logo=angular&logoColor=white" alt="Angular 18" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/PostgreSQL-16%20%2B%20Prisma-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/MongoDB-7%20%2B%20Mongoose-47A248?logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/Redis-7%20%2B%20Bull-DC382D?logo=redis&logoColor=white" alt="Redis" />
  <img src="https://img.shields.io/badge/Socket.IO-4-010101?logo=socketdotio&logoColor=white" alt="Socket.IO" />
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white" alt="Docker" />
</p>

## 1. Architecture Overview (Clean Architecture / Hexagonal)
Built as a cohesive fullstack platform combining **NestJS 10 (Clean Architecture: `domain` -> `application/{ports, use-cases}` -> `infrastructure` -> `presentation`)** and **Angular 18 + Tailwind CSS**:

```text
                       Nginx Reverse Proxy (:80)
  ├── /                ──► Angular 18 Console (30+ Pages, Support SLA Desk, Billing Estimator, Live Logs)
  ├── /api/v1/         ──► NestJS 10 Clean Architecture Core (:3000)
  │                          ├── PostgreSQL 16 + Prisma 6 (23 tables)
  │                          ├── MongoDB 7 + Mongoose (Compound Indexes, Aggregation, Z-Score Anomaly)
  │                          └── Redis 7 (Rate Limit, Cache, JWT Blacklist, Bull Queue)
  ├── /docs            ──► Swagger / OpenAPI UI
  └── /socket.io/      ──► Socket.IO Realtime Gateway (/gateway)
```

## 2. Core Features & Deep Business Logic
- **Clean Architecture Common Infrastructure (`src/common/`):** `AsyncLocalStorage` RequestContext (`correlationId`, `clientIp`, `locale`), Permission Matrix RBAC Guard (`@RequirePermission`, `@Public`), i18n Catalog (`vi`/`en`), and Winston JSON Logger.
- **Support Tickets & SLA Desk (`support-tickets/` + Angular `/support-tickets`):** Priority-based Response & Resolution SLA deadlines (`URGENT=15m/2h`, `HIGH=1h/4h`, `MEDIUM=4h/12h`, `LOW=8h/24h`), strict workflow state-machine transitions, automated SLA breach checks, comments, and realtime Socket.IO updates.
- **Tiered & Metered Billing Engine (`billing-engine/` + Angular `/billing-calculator`):** Strategy Pattern for `FIXED`, `METERED`, and `TIERED` volume pricing, coupon codes, 10% VAT, VietQR VND settlement, binary PDF invoices (`PDFKit`), and UTF-8 CSV export.
- **Enterprise API Gateway (`gateway/`):** Real IPv4 **CIDR Firewall** subnet blocking (`CidrMatcherRules`), Endpoint Policy custom rate limiting & automatic **PII Masking**, Redis rate limiting (`X-RateLimit-*`), automatic **Usage Alert** threshold triggering, Distributed Request Tracing Waterfall, Bull Queue HMAC-SHA256 Webhooks, and MongoDB Telemetry Aggregation + Z-Score Latency Anomaly Detection.

## 3. Repository Structure
```text
saas-api-platform/
├── saas-api-platform-backend/     # NestJS 10 Clean Architecture + Prisma + Mongoose + Redis/Bull + Socket.IO + Jest/Supertest
├── saas-api-platform-frontend/    # Angular 18 + Tailwind CSS + Socket.IO Client (30+ Developer & Admin Pages)
├── nginx/default.conf             # Reverse proxy (HTTP + WebSocket upgrade)
├── .github/workflows/ci-cd.yml    # GitHub Actions CI/CD
├── docs/adr/                      # Architecture Decision Records
└── docker-compose.yml             # PostgreSQL 16 + MongoDB 7 + Redis 7 + Backend + Frontend + Nginx
```

## 4. Quick Start & Verification
### Docker Compose
```bash
docker compose up -d --build
```
- Web Console: `http://localhost`
- API Base URL: `http://localhost:3000/api/v1`
- Swagger UI: `http://localhost:3000/docs`

### Local Development
```bash
# Backend
cd saas-api-platform-backend
cp .env.example .env
npm ci && npx prisma generate
npx prisma migrate deploy        # apply committed migrations
npm run prisma:seed              # demo data
npm run start:dev

# Quality gates (same as CI)
npm run lint && npm run typecheck
npm test                         # unit tests
npm run test:e2e                 # e2e against real PostgreSQL + Redis

# Frontend
cd saas-api-platform-frontend
npm ci && npm start
```
Default seeded accounts: `admin@saas-platform.com` / `Admin@123456` and `dev@saas-platform.com` / `Dev@123456`.
