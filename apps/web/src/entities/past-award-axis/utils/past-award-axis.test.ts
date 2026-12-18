import { describe, expect, test } from 'bun:test';

import { PAST_TOP_PP, pastOverCount, pastOverflowText } from './past-award-axis';

describe('지난 낙찰 그림 위 끝', () => {
  test('위 끝은 하한선 위 +0.3%p이고 같은 값은 넘지 않은 것으로 센다', () => {
    expect(PAST_TOP_PP).toBe(0.3);
    expect(pastOverCount(['0.0250', '0.3000', '0.4500', '3.5000', null])).toBe(2);
  });

  test('넘는 공고 한 줄은 ▲와 건수로 말하고 없으면 없다고 말한다', () => {
    expect(pastOverflowText(2)).toBe('▲ +0.3%p 넘는 공고 2건');
    expect(pastOverflowText(0)).toBe('+0.3%p 넘는 공고 없음');
  });

  test('크게 보기에서 위 끝이 바뀌면 그 값으로 센다', () => {
    expect(pastOverCount(['0.4500', '0.9500'], 0.6)).toBe(1);
    expect(pastOverflowText(1, 0.6)).toBe('▲ +0.6%p 넘는 공고 1건');
  });
});
