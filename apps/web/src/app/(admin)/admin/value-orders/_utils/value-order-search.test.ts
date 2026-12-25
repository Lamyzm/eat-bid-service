import { describe, expect, test } from 'bun:test';
import { createLoader } from 'nuqs/server';

import {
  areaPick,
  boardInputOf,
  businessPick,
  noticesInputOf,
  tabChange,
  valueOrderSearchParsers
} from './value-order-search';

const load = createLoader(valueOrderSearchParsers);

describe('값 배정 주소', () => {
  test('아무 조건이 없으면 사업장 탭과 서버의 이번 달로 읽는다', () => {
    expect(load('')).toEqual({
      tab: 'business',
      month: null,
      area: null,
      business: null,
      multiple: false
    });
  });

  test('계약이 막을 달과 번호는 없는 것으로 읽는다', () => {
    expect(load('?tab=other&month=2026-13&area=0&business=abc')).toEqual(load(''));
  });

  test('지역은 사업장 탭의 집계에만 싣고 공고에는 모든 조건을 싣는다', () => {
    const search = load('?tab=notice&month=2026-11&area=7&business=9&multiple=true');
    expect(boardInputOf(search)).toEqual({ month: '2026-11', areaId: null });
    expect(boardInputOf({ ...search, tab: 'business' }).areaId).toBe('7');
    expect(noticesInputOf(search)).toEqual({
      month: '2026-11',
      areaId: '7',
      businessId: '9',
      multipleOnly: true
    });
  });

  test('줄을 누르면 다른 거르기를 풀고 탭만 바꾸면 고른 사업장만 푼다', () => {
    expect(businessPick('9')).toEqual({ tab: 'notice', business: '9', area: null, multiple: null });
    expect(areaPick('7')).toEqual({ tab: 'notice', area: '7', business: null, multiple: null });
    expect(tabChange('area')).toEqual({ tab: 'area', business: null });
  });
});
