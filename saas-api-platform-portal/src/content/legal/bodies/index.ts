import type { Locale } from '@/i18n/locales';
import type { LegalBodies } from '../index';
import { en } from './en';
import { ja } from './ja';
import { ko } from './ko';
import { vi } from './vi';
import { zh } from './zh';

export const LEGAL_BODIES: Record<Locale, LegalBodies> = { vi, en, ja, ko, zh };
