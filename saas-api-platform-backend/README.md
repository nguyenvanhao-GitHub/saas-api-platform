# SaaS API Platform Backend (NestJS 10 + Prisma + Redis + Socket.IO)

Enterprise API Gateway, Metered Billing & Observability backend powered by **Node.js**, **NestJS 10**, **TypeScript**, **Prisma 6 (PostgreSQL)**, **Redis (`ioredis`)**, **Socket.IO**, **PDFKit**, and **Jest/Supertest**.

## Local Setup
```bash
cp .env.example .env
npm install
npx prisma generate
npx prisma db push
npm run prisma:seed
npm run start:dev
```

## Verification Commands
```bash
npm test          # Jest unit tests
npm run test:e2e  # Supertest E2E integration tests
npm run build     # NestJS production compilation
```
