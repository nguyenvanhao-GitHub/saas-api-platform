# SaaS API Platform — Fullstack Developer Marketplace, Gateway & Metered Billing

<p align="left">
  <img src="https://img.shields.io/badge/Node.js-20-339933?logo=nodedotjs&logoColor=white" alt="Node.js 20" />
  <img src="https://img.shields.io/badge/NestJS-10-E0234E?logo=nestjs&logoColor=white" alt="NestJS 10" />
  <img src="https://img.shields.io/badge/Angular-18-DD0031?logo=angular&logoColor=white" alt="Angular 18" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white" alt="Prisma 6" />
  <img src="https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white" alt="MongoDB 7" />
  <img src="https://img.shields.io/badge/Redis-7%20%2B%20Bull-DC382D?logo=redis&logoColor=white" alt="Redis & Bull" />
  <img src="https://img.shields.io/badge/Socket.IO-4-010101?logo=socketdotio&logoColor=white" alt="Socket.IO" />
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white" alt="Docker" />
</p>

## 1. Overview
**SaaS API Platform** is a complete fullstack enterprise API Marketplace, Gateway & Metered Billing platform built with **Node.js (NestJS 10)**, **Angular 18 (Tailwind CSS)**, **PostgreSQL 16 (Prisma 6)**, **MongoDB 7 (Mongoose)**, **Redis & Bull Queue**, **Socket.IO**, **Winston**, **Jest & Supertest**, **Docker Compose**, **Nginx**, and **GitHub Actions CI/CD**.

### Architecture Highlights
- **Polyglot Persistence:**
  - **PostgreSQL 16 + Prisma 6 (21 tables):** ACID transactional data for Users, Multi-API-Keys, Products, Subscriptions, Invoices, Payments, Coupons, Webhooks, Teams, Firewall, Policies, SLA Probes, and Audit Logs.
  - **MongoDB 7 + Mongoose (`gateway_event_logs`):** High-throughput gateway telemetry logs with **Compound Indexes** (`{ endpoint: 1, createdAt: -1 }`, `{ statusCode: 1, createdAt: -1 }`) and **Aggregation Pipeline** analytics (`GET /api/v1/analytics/mongo-summary`).
- **Redis Caching, Rate Limiting & Bull Queue:**
  - Token Bucket / Fixed Window rate limiting (`X-RateLimit-*` headers), product catalog caching with prefix invalidation, JWT revocation blacklist on logout, and **Bull Queue** (`webhook-dispatch`) async HMAC-SHA256 webhook worker with exponential retries.
- **Realtime Socket.IO (End-to-End):**
  - NestJS WebSocket Gateway (`/gateway`) streaming live API executions (`gateway:log`) and billing notifications (`notification:new`) directly into the Angular 18 `LiveLogsComponent` via `socket.io-client`.
- **Metered Billing & Security:**
  - JWT Access/Refresh Tokens + RBAC (`ROLE_ADMIN`, `ROLE_DEVELOPER`), binary PDF invoice generation (`PDFKit`), UTF-8 CSV export, Stripe Card + Dynamic VietQR payments, CIDR IP Firewall, PII Data Masking, Distributed Tracing Waterfall, Helmet, Winston JSON Logger, and Swagger UI (`/docs`).

## 2. Quick Start
### Docker Compose (Full Stack)
```bash
docker compose up -d --build
```
- Web Portal (Angular 18): `http://localhost`
- Backend API (NestJS 10): `http://localhost:3000/api/v1`
- Swagger API Docs: `http://localhost:3000/docs`

### Local Development & Verification
#### Backend
```bash
cd saas-api-platform-backend
cp .env.example .env
npm install
npx prisma generate
npx prisma db push
npm run prisma:seed
npm test           # Jest unit tests (Crypto/PII, Redis, MongoDB Telemetry Aggregation)
npm run test:e2e   # Supertest E2E integration tests
npm run build
npm run start:dev
```
Default seeded accounts:
- Admin: `admin@saas-platform.com` / `Admin@123456`
- Developer: `dev@saas-platform.com` / `Dev@123456`

#### Frontend
```bash
cd saas-api-platform-frontend
npm install
npm run build
npm start
```
