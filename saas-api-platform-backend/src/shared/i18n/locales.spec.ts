import { resolveLocale } from './locales';

describe('resolveLocale', () => {
  it.each([
    [undefined, 'vi'],
    ['', 'vi'],
    ['en', 'en'],
    ['en-US,en;q=0.9', 'en'],
    ['ja-JP', 'ja'],
    ['ko-KR,ko;q=0.9,en;q=0.8', 'ko'],
    ['zh-CN', 'zh'],
    ['zh-TW', 'zh'],
    ['zh-Hans', 'zh'],
    ['fr-FR,fr;q=0.9', 'vi'],
    ['fr-FR,ja;q=0.5', 'ja'],
    ['en;q=0.3,ja;q=0.8', 'ja'],
    ['ja;q=0,en', 'en'],
    ['*', 'vi'],
  ])('maps %p to %s', (header, expected) => {
    expect(resolveLocale(header)).toBe(expected);
  });
});
