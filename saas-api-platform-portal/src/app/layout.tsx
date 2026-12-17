import type { Metadata, Viewport } from 'next';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { config } from '@/lib/config';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(config.siteUrl),
  title: {
    default: 'SaaS API Platform — API gateway đa tổ chức',
    template: '%s · SaaS API Platform',
  },
  description:
    'Đưa API của bạn ra sau một gateway: xác thực bằng API key, giới hạn tần suất, che dữ liệu cá nhân, cache và tính cước theo lượt gọi.',
  openGraph: {
    type: 'website',
    siteName: 'SaaS API Platform',
    locale: 'vi_VN',
  },
};

export const viewport: Viewport = {
  themeColor: '#020617',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="vi" className="h-full">
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-brand-600 focus:px-3 focus:py-2 focus:text-white"
        >
          Bỏ qua điều hướng
        </a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
