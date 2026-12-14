import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const adminHash = await bcrypt.hash('Admin@123456', 10);
  const devHash = await bcrypt.hash('Dev@123456', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@saas-platform.com' },
    update: { passwordHash: adminHash, status: 'ACTIVE', isDeleted: false },
    create: {
      email: 'admin@saas-platform.com',
      passwordHash: adminHash,
      fullName: 'Platform Administrator',
      role: 'ROLE_ADMIN',
      apiKey: 'sk_live_admin_master_key_999',
      status: 'ACTIVE',
      createdBy: 'SEED',
    },
  });

  const dev = await prisma.user.upsert({
    where: { email: 'dev@saas-platform.com' },
    update: { passwordHash: devHash, status: 'ACTIVE', isDeleted: false },
    create: {
      email: 'dev@saas-platform.com',
      passwordHash: devHash,
      fullName: 'Senior Developer',
      role: 'ROLE_DEVELOPER',
      apiKey: 'sk_live_developer_test_key_888',
      status: 'ACTIVE',
      createdBy: 'SEED',
    },
  });

  for (const u of [admin, dev]) {
    if (u.apiKey) {
      await prisma.apiKey.upsert({
        where: { apiKey: u.apiKey },
        update: { isActive: true, isDeleted: false },
        create: {
          userId: u.id,
          keyName: 'Primary Production Key',
          apiKey: u.apiKey,
          scopes: 'read:all,write:all',
          rateLimitPerMinute: u.role === 'ROLE_ADMIN' ? 300 : 60,
          isActive: true,
        },
      });
    }
  }

  const products = [
    {
      code: 'BUSINESS_DATA_API',
      name: 'Business Tax & NAPAS Bank Lookup API',
      description: 'Enterprise tax code & VietQR bank BIN lookup suite.',
      basePrice: 29.0,
      planType: 'METERED',
      rateLimitPerMinute: 120,
    },
    {
      code: 'AI_VISION_OCR_PRO',
      name: 'AI OCR & Sentiment Analysis Pro',
      description: 'High-accuracy ID OCR, sentiment analysis and SEO content APIs.',
      basePrice: 79.0,
      planType: 'METERED',
      rateLimitPerMinute: 180,
    },
    {
      code: 'FINANCE_MARKET_FEED',
      name: 'Realtime FX, SJC Gold & Crypto Feed',
      description: 'Low-latency financial market rates and telemetry streaming.',
      basePrice: 49.0,
      planType: 'FIXED',
      rateLimitPerMinute: 240,
    },
    {
      code: 'TELECOM_OTP_GATEWAY',
      name: 'SMS Brandname & OTP Delivery Gateway',
      description: 'Reliable OTP and transactional notification gateway.',
      basePrice: 39.0,
      planType: 'METERED',
      rateLimitPerMinute: 100,
    },
  ];

  const createdProducts: any[] = [];
  for (const p of products) {
    const rec = await prisma.apiProduct.upsert({
      where: { code: p.code },
      update: p,
      create: p,
    });
    createdProducts.push(rec);
  }

  await prisma.subscription.upsert({
    where: {
      userId_productId: { userId: dev.id, productId: createdProducts[0].id },
    },
    update: { status: 'ACTIVE', isDeleted: false },
    create: {
      userId: dev.id,
      productId: createdProducts[0].id,
      status: 'ACTIVE',
      totalRequestsUsed: 1420n,
    },
  });

  await prisma.invoice.upsert({
    where: { invoiceNumber: 'INV-2026-0001' },
    update: {},
    create: {
      invoiceNumber: 'INV-2026-0001',
      userId: dev.id,
      amount: 49.5,
      s3PdfUrl: '/api/v1/invoices/INV-2026-0001/pdf',
      status: 'PENDING',
    },
  });

  await prisma.coupon.upsert({
    where: { code: 'WELCOME50' },
    update: {},
    create: {
      code: 'WELCOME50',
      discountType: 'PERCENTAGE',
      discountValue: 50,
      maxUses: 1000,
      timesUsed: 5,
      expiresAt: new Date('2027-12-31T23:59:59Z'),
      status: 'ACTIVE',
    },
  });

  const existingProbes = await prisma.slaProbe.count();
  if (existingProbes === 0) {
    await prisma.slaProbe.createMany({
      data: [
        {
          name: 'NestJS API Gateway Health',
          targetUrl: 'http://localhost:3000/api/v1/health',
          httpMethod: 'GET',
          expectedStatus: 200,
          checkIntervalSeconds: 30,
          lastLatencyMs: 18n,
          uptimePercentage: 99.99,
          status: 'HEALTHY',
        },
        {
          name: 'Public Status Endpoint',
          targetUrl: 'http://localhost:3000/api/v1/public/status',
          httpMethod: 'GET',
          expectedStatus: 200,
          checkIntervalSeconds: 60,
          lastLatencyMs: 24n,
          uptimePercentage: 99.97,
          status: 'HEALTHY',
        },
      ],
    });
  }

  const existingPolicies = await prisma.endpointPolicy.count();
  if (existingPolicies === 0) {
    await prisma.endpointPolicy.createMany({
      data: [
        {
          endpointPath: '/api/v1/payments/card/pay',
          httpMethod: 'POST',
          rateLimitPerMin: 15,
          burstCapacity: 5,
          isPiiMaskingEnabled: true,
          isActive: true,
        },
        {
          endpointPath: '/api/v1/gateway/execute',
          httpMethod: 'POST',
          rateLimitPerMin: 60,
          burstCapacity: 20,
          isPiiMaskingEnabled: true,
          isActive: true,
        },
      ],
    });
  }

  console.log('Seed completed: admin@saas-platform.com / dev@saas-platform.com');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
