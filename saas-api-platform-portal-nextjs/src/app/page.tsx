import { PricingCalculator } from '../components/PricingCalculator';

const SERVICES = [
  {
    name: 'Core API Gateway & ITSM Desk',
    stack: 'NestJS 10 • TypeScript • Clean Architecture',
    storage: 'PostgreSQL 16 (Prisma) + MongoDB 7 (Mongoose) + Redis/Bull',
  },
  {
    name: 'Developer & Admin Console',
    stack: 'Angular 18 • Tailwind CSS • Socket.IO Client',
    storage: '30+ Enterprise Pages & Realtime Log Tail',
  },
  {
    name: 'Financial Settlement & VietQR Engine',
    stack: 'C# • .NET 8 ASP.NET Core Minimal API',
    storage: 'High-precision Decimal Billing & Bank Reconciliation',
  },
  {
    name: 'AI Telemetry & Anomaly Service',
    stack: 'Python 3 • FastAPI • Z-Score Engine',
    storage: 'Latency Spike Detection & Bilingual Sentiment Analysis',
  },
];

export default function HomePage() {
  return (
    <main className="container">
      <span className="badge">Next.js 15 App Router • SSR Public Portal</span>
      <h1 style={{ fontSize: 36, marginBottom: 8 }}>
        SaaS API Platform — Polyglot Microservices Ecosystem
      </h1>
      <p style={{ color: '#94a3b8', maxWidth: 740, lineHeight: 1.6 }}>
        Public Developer Showcase &amp; Interactive Pricing Portal built with
        Next.js &amp; React 19, complementing the Angular 18 Enterprise Console,
        NestJS Clean Architecture Core, C# .NET 8 Settlement Engine, and Python
        FastAPI Telemetry Service.
      </p>

      <div className="grid">
        {SERVICES.map((svc) => (
          <div className="card" key={svc.name}>
            <h3 style={{ marginTop: 0, color: '#38bdf8' }}>{svc.name}</h3>
            <p style={{ margin: '6px 0', fontWeight: 600, fontSize: 14 }}>
              {svc.stack}
            </p>
            <p style={{ margin: 0, color: '#94a3b8', fontSize: 13 }}>
              {svc.storage}
            </p>
          </div>
        ))}
      </div>

      <PricingCalculator />
    </main>
  );
}
