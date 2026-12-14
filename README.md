# SaaS API Platform — Realtime Service & Ticket Management

<p align="left">
  <img src="https://img.shields.io/badge/Node.js-20-339933?logo=nodedotjs&logoColor=white" alt="Node.js 20" />
  <img src="https://img.shields.io/badge/NestJS-10-E0234E?logo=nestjs&logoColor=white" alt="NestJS 10" />
  <img src="https://img.shields.io/badge/Angular-18-DD0031?logo=angular&logoColor=white" alt="Angular 18" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white" alt="Redis" />
  <img src="https://img.shields.io/badge/Socket.IO-4-010101?logo=socketdotio&logoColor=white" alt="Socket.IO" />
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white" alt="Docker" />
</p>

A fullstack realtime service & support ticket management platform built with **Node.js (NestJS 10)**, **Angular 18**, **MongoDB**, **Redis**, **Socket.IO**, **Docker**, **Nginx**, and **GitHub Actions CI/CD**.

## Tech Stack
- **Backend:** Node.js, NestJS 10, TypeScript, Mongoose (MongoDB with Compound Indexes & Aggregation), Passport JWT + RBAC (`RolesGuard`), `class-validator`, Helmet, Rate Limiting (`@nestjs/throttler`), Swagger (`/docs`)
- **Realtime:** Socket.IO WebSocket Gateway (`/tickets` namespace) broadcasting `ticket:created`, `ticket:updated`, `ticket:deleted`
- **Caching:** Redis (`ioredis`) with prefix-based cache invalidation on writes and graceful in-memory fallback
- **Frontend:** Angular 18 (Standalone Components), RxJS, `socket.io-client`
- **Testing:** Jest unit tests + Supertest E2E integration tests (`Auth -> Create -> Redis Cache Hit -> Status Update -> RBAC Delete`)
- **DevOps:** Docker Compose, Nginx Reverse Proxy (HTTP + WebSocket upgrade), GitHub Actions CI/CD

## Architecture
```text
Browser (Angular 18 + Socket.IO)
        │
        ▼
  Nginx Reverse Proxy (:80)
   ├── /           ──► Angular Web Container
   ├── /api        ──► NestJS API Container (:3000)
   ├── /docs       ──► Swagger UI
   └── /socket.io  ──► NestJS WebSocket Gateway
                           ├── MongoDB (Indexed Tickets & Users)
                           └── Redis (List & Stats Caching)
```

## Quick Start (Docker Compose)
```bash
cp api/.env.example api/.env
docker compose up -d --build
```
- Web App: `http://localhost`
- Swagger API Docs: `http://localhost/docs`
- Health Check: `http://localhost/api/health`

## Local Development & Tests
### Backend (`api/`)
```bash
cd api
npm install
npm test           # Unit tests
npm run test:e2e   # Supertest integration tests
npm run build
npm run start:dev
```

### Frontend (`web/`)
```bash
cd web
npm install
npm run build
npm start
```

## CI/CD Setup (GitHub Actions + AWS EC2)
1. Push to `main` triggers automated API unit tests, Supertest E2E tests, API build, and Angular production build.
2. Add repository secrets (`EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`) and variable `ENABLE_DEPLOY=true` to enable automatic SSH deployment with Docker Compose.
