import { describe, expect, test } from 'bun:test';

import { idPages } from './id-pages';

describe('한 번에 물을 공고 묶음', () => {
  test('겹친 번호는 한 번만 묻고 상한만큼씩 나눈다', () => {
    expect(idPages(['1', '2', '2', '3', '4', '5'], 2)).toEqual([['1', '2'], ['3', '4'], ['5']]);
  });

  test('물을 공고가 없으면 묶음도 없다', () => {
    expect(idPages([], 100)).toEqual([]);
  });
});
