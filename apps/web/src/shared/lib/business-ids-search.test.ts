import { describe, expect, test } from 'bun:test';

import {
  BUSINESS_IDS_SEARCH_KEY,
  businessIdsParser,
  parseBusinessIds,
  serializeBusinessIds
} from './business-ids-search';

describe('고른 사업장 주소 값(biz)', () => {
  test('결과 화면이 쓰던 이름을 잇고, 옛 주소의 사업장 하나는 한 곳 고름으로 읽는다', () => {
    expect(BUSINESS_IDS_SEARCH_KEY).toBe('biz');
    expect(parseBusinessIds('7')).toEqual(['7']);
  });

  test('쉼표로 이은 id를 고른 차례 그대로 읽고, 같은 차례로 다시 쓴다', () => {
    const ids = parseBusinessIds('12,3,101');
    expect(ids).toEqual(['12', '3', '101']);
    expect(serializeBusinessIds(ids ?? [])).toBe('12,3,101');
  });

  test('같은 id가 다시 오면 처음 자리만 남긴다', () => {
    expect(parseBusinessIds('3,7,3')).toEqual(['3', '7']);
  });

  test('비었거나 하나라도 숫자 id가 아니면 축째 버려 사업장 전체가 된다', () => {
    expect(parseBusinessIds('')).toBeNull();
    expect(parseBusinessIds('3,해들푸드')).toBeNull();
    expect(parseBusinessIds('3,007')).toBeNull();
    expect(parseBusinessIds('3,,7')).toBeNull();
  });

  test('계정 사업장 상한(50곳)을 넘는 목록은 버린다', () => {
    const many = Array.from({ length: 51 }, (_, index) => String(index + 1)).join(',');
    expect(parseBusinessIds(many)).toBeNull();
  });

  test('parser는 차례가 다른 같은 사업장을 다른 값으로 본다', () => {
    expect(businessIdsParser.eq(['1', '2'], ['1', '2'])).toBe(true);
    expect(businessIdsParser.eq(['1', '2'], ['2', '1'])).toBe(false);
    expect(businessIdsParser.serialize(['5', '1'])).toBe('5,1');
  });
});
