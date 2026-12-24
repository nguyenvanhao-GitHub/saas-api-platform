import type { TranslationService } from '../services/translation.service';

/** Name of a price step. A step this console does not know yet keeps the name the API gave. */
export function tierLabel(
  i18n: Pick<TranslationService, 't'>,
  step: { code: string; tier: string },
): string {
  const key = `tier.${step.code}`;
  const text = i18n.t(key);
  return text === key ? step.tier : text;
}
