import { describe, expect, test } from 'bun:test';

import { businessIdsOf } from './results-search';

describe('내 지역 최근 낙찰 주소 조건', () => {
  test('틀린 사업장 번호는 버리고 맞는 번호는 그대로 쓴다', () => {
    expect(businessIdsOf({ biz: '0x1' })).toEqual([]);
    expect(businessIdsOf({ biz: '22' })).toEqual(['22']);
    expect(businessIdsOf({ biz: null })).toEqual([]);
  });
});
