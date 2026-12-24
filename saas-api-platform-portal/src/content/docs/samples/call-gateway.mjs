const MAX_RETRIES = 3;

export async function callGateway(url, init = {}, attempt = 0) {
  const headers = new Headers(init.headers);
  headers.set('X-API-KEY', process.env.SAAS_API_KEY);
  const response = await fetch(url, { ...init, headers });

  // 429: over a limit. 503: the backend is paused. Retry-After says for how long.
  const refused = response.status === 429 || response.status === 503;
  const seconds = Number(response.headers.get('Retry-After'));
  if (!refused || !(seconds > 0) || attempt >= MAX_RETRIES) return response;

  await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
  return callGateway(url, init, attempt + 1);
}
