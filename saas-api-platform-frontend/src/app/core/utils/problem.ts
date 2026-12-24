/** What the API answers to a refused request (RFC 9457), as far as the console reads it. */
interface Problem {
  detail?: string;
  code?: string;
  /** One line for each field that is not valid. */
  errors?: string[];
}

function problem(error: unknown): Problem {
  const body = (error as { error?: unknown } | null)?.error;
  return body && typeof body === 'object' ? body : {};
}

/** Why the API refused, in the language of the console; empty when it gave no reason. */
export function problemText(error: unknown): string {
  const { errors, detail } = problem(error);
  return (Array.isArray(errors) && errors.length > 0 ? errors.join('\n') : detail) || '';
}

/** The code the API gave with it, for example MFA_REQUIRED. */
export const problemCode = (error: unknown): string | undefined => problem(error).code;
