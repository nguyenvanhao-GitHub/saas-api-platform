import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SaaS API Platform — Developer Portal & Live Pricing (Next.js)',
  description:
    'Polyglot Fullstack Portal built with Next.js App Router, React 19, TypeScript consuming NestJS, .NET 8 & Python services.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
