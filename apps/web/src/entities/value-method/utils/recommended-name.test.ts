import { describe, expect, test } from 'bun:test';

import { recommendedNameOf, shortRecommendedNameOf } from './recommended-name';

describe('eatbid 추천의 이름', () => {
  test('글만 쓰는 자리는 합친 방식을 이름 뒤에 붙인다', () => {
    expect(recommendedNameOf('k2')).toBe('eatbid 추천 K2');
    expect(recommendedNameOf(null)).toBe('eatbid 추천');
    expect(shortRecommendedNameOf('v6')).toBe('추천 V6');
    expect(shortRecommendedNameOf(null)).toBe('추천');
  });
});
