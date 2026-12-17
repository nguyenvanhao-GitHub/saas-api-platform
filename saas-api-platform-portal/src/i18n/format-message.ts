/** Fills `{name}` placeholders: format('Up to {n}', { n: 60 }) → 'Up to 60'. */
export function format(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
