import { notFound } from 'next/navigation';

/**
 * Any path under a language that the site does not have, such as /ko/nope,
 * so the visitor gets the 404 page of [lang] in their language instead of
 * the framework's untranslated one.
 */
export default function UnknownPage(): never {
  notFound();
}
