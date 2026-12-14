# SaaS API Platform — Polyglot Clean-Architecture Microservices Ecosystem

<p align="left">
  <img src="https://img.shields.io/badge/Node.js-20-339933?logo=nodedotjs&logoColor=white" alt="Node.js 20" />
  <img src="https://img.shields.io/badge/NestJS-10-E0234E?logo=nestjs&logoColor=white" alt="NestJS 10" />
  <img src="https://img.shields.io/badge/Angular-18-DD0031?logo=angular&logoColor=white" alt="Angular 18" />
  <img src="https://img.shields.io/badge/Next.js-15%20%2F%20React%2019-000000?logo=nextdotjs&logoColor=white" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/C%23%20%2F%20.NET-8.0-512BD4?logo=dotnet&logoColor=white" alt=".NET 8" />
  <img src="https://img.shields.io/badge/Python-FastAPI-009688?logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/PostgreSQL-16%20%2B%20Prisma-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/MongoDB-7%20%2B%20Mongoose-47A248?logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/Redis-7%20%2B%20Bull-DC382D?logo=redis&logoColor=white" alt="Redis" />
  <img src="https://img.shields.io/badge/Socket.IO-4-010101?logo=socketdotio&logoColor=white" alt="Socket.IO" />
</p>

## 1. Clean Architecture & Polyglot Microservices Overview
Designed around **Hexagonal / Clean Architecture** (`domain` -> `application/{ports, use-cases}` -> `infrastructure/persistence` -> `presentation/http`) with shared `common/` cross-cutting infrastructure (`AsyncLocalStorage` RequestContext, Permission Matrix RBAC Guard, i18n, Winston JSON Logging).

```text
                       Nginx API Gateway (:80)
  ├── /                ──► Angular 18 Enterprise Console (30+ Pages + Socket.IO)
  ├── /portal/         ──► Next.js 15 / React 19 Public Showcase & Pricing Portal
  ├── /api/v1/         ──► NestJS 10 Core API (Clean Architecture)
  │                          ├── PostgreSQL 16 (Prisma 6 - 23 tables)
  │                          ├── MongoDB 7 (Mongoose Compound Index & Aggregation)
  │                          ├── Redis 7 (Token Bucket, Cache, JWT Blacklist, Bull Queue)
  │                          └── Socket.IO (/gateway realtime logs & alerts)
  ├── /api/settlement/ ──► C# / .NET 8 Financial Settlement & VietQR Reconciler
  └── /ai/             ──► Python 3 FastAPI Latency Anomaly & Sentiment Service
```

## 2. Core Modules & Deep Business Logic
- **ITSM Support Tickets & SLA Engine (`support-tickets/` — Clean Architecture):** Priority-based response/resolution SLA deadlines (`URGENT=15m/2h`, `HIGH=1h/4h`, `MEDIUM=4h/12h`, `LOW=8h/24h`), strict workflow state-machine transitions, automated SLA breach evaluation, internal/public comments, and realtime Socket.IO notifications.
- **Tiered & Metered Billing Engine (`billing-engine/` + `.NET 8 Settlement`):** Strategy Pattern supporting `FIXED`, `METERED`, and `TIERED` volume discounts, coupon codes, 10% VAT, VietQR VND conversion, and bank-transfer reconciliation.
- **Enterprise Gateway Enforcement (`gateway/`):** Real IPv4 CIDR subnet Firewall (`CidrMatcherRules`), Endpoint Policy custom rate limiting & automatic PII masking (email/card/phone), Redis Token Bucket rate limiting, automatic `UsageAlert` threshold triggering, PostgreSQL distributed tracing, and MongoDB telemetry aggregation.
- **Full Developer & Admin Console (`Angular 18`) + Public SSR Portal (`Next.js 15 / React 19`).**

## 3. Quick Verification Across All Stacks
```bash
# 1. NestJS Core (Prisma + Unit + Supertest E2E + Build)
cd saas-api-platform-backend && npm install && npx prisma generate && npm test && npm run test:e2e && npm run build

# 2. Angular 18 Console
cd saas-api-platform-frontend && npm install && npm run build

# 3. Next.js 15 / React 19 Portal
cd saas-api-platform-portal-nextjs && npm install && npm run build

# 4. C# / .NET 8 Settlement Microservice (xUnit)
cd saas-api-platform-billing-dotnet && dotnet test SaasBilling.Tests/SaasBilling.Tests.csproj

# 5. Python 3 FastAPI AI Service (unittest)
cd saas-api-platform-ai-python && python -m unittest discover -s tests -v
```

## 4. Run Everything via Docker Compose
```bash
docker compose up -d --build
```
