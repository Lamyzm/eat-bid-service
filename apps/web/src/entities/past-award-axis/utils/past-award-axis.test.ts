import { describe, expect, test } from 'bun:test';

import { PAST_TOP_PP, pastOverCount, pastOverflowText } from './past-award-axis';

describe('지난 낙찰 그림 위 끝', () => {
  test('위 끝은 하한선 위 +0.3%p이고 같은 값은 넘지 않은 것으로 센다', () => {
    expect(PAST_TOP_PP).toBe(0.3);
    expect(pastOverCount(['0.0250', '0.3000', '0.4500', '3.5000', null])).toBe(2);
  });

  test('넘게 낙찰된 공고와 사업장이 넣은 값을 기호 없이 한 문장으로 말한다', () => {
    expect(pastOverflowText({ awards: 4, own: { name: '오뚜기축산', count: 2 } })).toBe(
      '하한선보다 0.3%p 넘게 낙찰된 4건과 오뚜기축산이 넣은 값 2건은 그림에 나오지 않아요'
    );
  });

  test('낙찰만 넘거나 넣은 값만 넘으면 그것만 말한다', () => {
    expect(pastOverflowText({ awards: 2 })).toBe(
      '하한선보다 0.3%p 넘게 낙찰된 2건은 그림에 나오지 않아요'
    );
    expect(pastOverflowText({ awards: 0, own: { name: '오뚜기축산', count: 1 } })).toBe(
      '오뚜기축산이 넣은 값 1건은 하한선보다 0.3%p 넘게 높아 그림에 나오지 않아요'
    );
  });

  test('업체 이름 끝에 받침이 없으면 가를 붙인다', () => {
    expect(pastOverflowText({ awards: 0, own: { name: '장유푸드', count: 1 } })).toBe(
      '장유푸드가 넣은 값 1건은 하한선보다 0.3%p 넘게 높아 그림에 나오지 않아요'
    );
  });

  test('넘는 것이 없으면 문장을 내지 않는다', () => {
    expect(pastOverflowText({ awards: 0 })).toBeNull();
    expect(pastOverflowText({ awards: 0, own: { name: '오뚜기축산', count: 0 } })).toBeNull();
  });

  test('크게 보기에서 위 끝이 바뀌면 그 값으로 센다', () => {
    expect(pastOverCount(['0.4500', '0.9500'], 0.6)).toBe(1);
    expect(pastOverflowText({ awards: 1, top: 0.6 })).toBe(
      '하한선보다 0.6%p 넘게 낙찰된 1건은 그림에 나오지 않아요'
    );
  });
});
