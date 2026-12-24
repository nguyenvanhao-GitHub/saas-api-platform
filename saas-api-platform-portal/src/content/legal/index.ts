import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { hasLocale, type Locale } from '@/i18n/locales';
import { alternates } from '@/i18n/metadata';

export const LEGAL_SLUGS = ['terms', 'privacy'] as const;
export type LegalSlug = (typeof LEGAL_SLUGS)[number];
export type LegalBodies = Record<LegalSlug, () => ReactNode>;

/** Day of the last change to the texts. Change it together with all five languages. */
export const LEGAL_UPDATED = '2026-12-24';

interface LegalMeta {
  title: string;
  description: string;
}

export const LEGAL_META: Record<Locale, Record<LegalSlug, LegalMeta>> = {
  vi: {
    terms: {
      title: 'Điều khoản sử dụng',
      description: 'Quy tắc khi dùng nền tảng: tài khoản, gói cước, hóa đơn và việc tạm ngừng.',
    },
    privacy: {
      title: 'Chính sách quyền riêng tư',
      description: 'Chúng tôi lưu dữ liệu cá nhân nào, để làm gì, trong bao lâu và ai nhận được.',
    },
  },
  en: {
    terms: {
      title: 'Terms of service',
      description: 'The rules for using the platform: accounts, plans, invoices and suspension.',
    },
    privacy: {
      title: 'Privacy policy',
      description: 'Which personal data we store, what for, for how long, and who receives it.',
    },
  },
  ja: {
    terms: {
      title: '利用規約',
      description:
        'アカウント、プラン、請求書、利用停止など、プラットフォームを使う際の決まりです。',
    },
    privacy: {
      title: 'プライバシーポリシー',
      description: '保存する個人データ、その目的、保存期間、提供先を説明します。',
    },
  },
  ko: {
    terms: {
      title: '이용약관',
      description: '계정, 요금제, 청구서, 이용 정지 등 플랫폼을 사용할 때의 규칙입니다.',
    },
    privacy: {
      title: '개인정보 처리방침',
      description: '어떤 개인 정보를 왜, 얼마나 오래 저장하고 누구에게 전달하는지 설명합니다.',
    },
  },
  zh: {
    terms: {
      title: '服务条款',
      description: '使用本平台的规则：账户、套餐、发票和暂停服务。',
    },
    privacy: {
      title: '隐私政策',
      description: '我们保存哪些个人数据、用途、保存多久，以及谁会收到。',
    },
  },
};

/** The texts are drafts, so search engines must not list them. */
export function legalMetadata(lang: string, slug: LegalSlug): Metadata {
  if (!hasLocale(lang)) return {};
  return {
    ...LEGAL_META[lang][slug],
    alternates: alternates(lang, `/${slug}`),
    robots: { index: false, follow: true },
  };
}
