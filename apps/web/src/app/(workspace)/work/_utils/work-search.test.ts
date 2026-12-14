import { describe, expect, test } from 'bun:test';

import { conditionsOf, hasConditions, nextSelection } from './work-search';

const ALL = ['1', '2', '3'] as const;

describe('넣을 공고 주소 조건(work-search)', () => {
  test('아무것도 고르지 않은 상태에서 한 칸을 끄면 나머지를 고른다', () => {
    expect(nextSelection(ALL, [], '2', false)).toEqual(['1', '3']);
  });

  test('다시 켜서 모두가 되면 빈 고름으로 돌려 주소에서 지운다', () => {
    expect(nextSelection(ALL, ['1', '3'], '2', true)).toEqual([]);
  });

  test('마지막 칸을 꺼도 빈 고름(모두)으로 뒤집지 않는다', () => {
    expect(nextSelection(ALL, ['1'], '1', false)).toEqual(['1']);
  });

  test('고른 차례는 판의 차례를 따른다', () => {
    expect(nextSelection(ALL, ['3'], '1', true)).toEqual(['1', '3']);
  });

  test('틀린 번호가 섞인 축은 통째로 버리고 같은 번호는 한 번만 둔다', () => {
    const conditions = conditionsOf({ business: ['12', 'x1'], area: ['4901', '4901'], item: [] });
    expect(conditions.businessIds).toEqual([]);
    expect(conditions.eligibilityAreaIds).toEqual(['4901']);
    expect(hasConditions(conditions)).toBe(true);
  });

  test('세 축이 모두 비면 조건이 없는 것이다', () => {
    expect(hasConditions(conditionsOf({ business: [], area: [], item: [] }))).toBe(false);
  });
});
