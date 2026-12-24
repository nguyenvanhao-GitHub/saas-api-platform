import { LEGAL_META, LEGAL_UPDATED, type LegalSlug } from '@/content/legal';
import { LEGAL_BODIES } from '@/content/legal/bodies';
import type vi from '@/i18n/dictionaries/vi.json';
import { format } from '@/i18n/format-message';
import { type Locale, LOCALE_TAGS } from '@/i18n/locales';

/** Terms or privacy policy, with the note that both are still drafts. */
export function LegalPage({
  lang,
  slug,
  t,
}: {
  lang: Locale;
  slug: LegalSlug;
  t: (typeof vi)['legal'];
}) {
  const { title, description } = LEGAL_META[lang][slug];
  const Body = LEGAL_BODIES[lang][slug];
  const date = new Intl.DateTimeFormat(LOCALE_TAGS[lang], {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(LEGAL_UPDATED));

  return (
    <div className="container-page py-14">
      <article className="doc">
        <h1>{title}</h1>
        <p className="text-lg text-slate-400">{description}</p>
        <div
          role="note"
          className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-5 py-4 text-amber-200"
        >
          <p className="my-0 font-semibold">{t.draftTitle}</p>
          <p className="my-0">{t.draft}</p>
          <p className="my-0">{t.prevailing}</p>
        </div>
        <p className="text-sm text-slate-400">{format(t.updated, { date })}</p>
        <Body />
      </article>
    </div>
  );
}
