import type { Locale } from '@/i18n/locales';
import type { DocBodies } from '../index';
import { en } from './en';
import { ja } from './ja';
import { ko } from './ko';
import { vi } from './vi';
import { zh } from './zh';

/** Page bodies per language. Doc pages are prerendered, so loading them all costs nothing at runtime. */
export const DOC_BODIES: Record<Locale, DocBodies> = { vi, en, ja, ko, zh };
