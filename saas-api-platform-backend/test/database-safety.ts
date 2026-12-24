const NAME = 'saas_api_platform_test';

export function assertTestDatabase(url: URL, actualName = NAME) {
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    url.pathname !== '/' + NAME ||
    actualName !== NAME ||
    !['', '?schema=public'].includes(url.search)
  ) {
    throw new Error('Refusing to modify a non-local or non-test database');
  }
}
