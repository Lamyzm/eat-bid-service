import { expect, test } from 'bun:test';

import { shareText } from './share';

test('몫은 소수 한 자리이고, 넣은 공고가 없으면 줄표다', () => {
  expect(shareText(14, 185)).toBe('7.6%');
  expect(shareText(5, 5)).toBe('100.0%');
  expect(shareText(0, 0)).toBe('–');
});
