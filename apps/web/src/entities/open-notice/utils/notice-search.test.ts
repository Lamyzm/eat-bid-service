import { describe, expect, test } from 'bun:test';
import { createLoader } from 'nuqs/server';

import { TODAY } from '@/app/(workspace)/work/__fixtures__/notices';
import { resolveItems } from './items';
import { listInputOf, summaryInputOf } from './notice-input';
import {
  hasConditions,
  NO_CONDITIONS,
  noticeSearchParsers,
  withoutLooseHour,
  type NoticeSearch
} from './notice-search';

const load = createLoader(noticeSearchParsers);

describe('넣을 공고 주소 읽기(notice-search)', () => {
  test('아무것도 없으면 처음 상태이고 조건이 없다', () => {
    const { biz, ...search } = load('');
    expect(biz).toEqual([]);
    expect<NoticeSearch>(search).toEqual(NO_CONDITIONS);
    expect(hasConditions(search)).toBe(false);
  });

  test('전국 고름은 처음 상태와 다르다', () => {
    const { area } = load('?area=all');
    expect(area).toEqual([]);
    expect(hasConditions({ ...NO_CONDITIONS, area })).toBe(true);
  });

  test('모든 품목을 고른 주소는 처음 상태와 다르고, 모르는 품목 이름만 적힌 주소는 처음 상태로 읽는다', () => {
    expect(load('?item=all').item).toEqual([]);
    expect(hasConditions({ ...NO_CONDITIONS, item: [] })).toBe(true);
    expect(load('?item=없는품목').item).toBeNull();
    expect(noticeSearchParsers.item.serialize([])).toBe('all');
  });

  test('틀린 값은 그 조건만 버린다', () => {
    expect(load('?area=abc&day=2026-02-30&hour=24&floor=87&item=육류&fresh=true')).toMatchObject({
      area: null,
      day: null,
      hour: null,
      floor: null,
      item: ['육류'],
      fresh: true
    });
  });

  test('번호 범위를 넘는 지역은 서버로 보내지 않는다', () => {
    expect(load('?area=9223372036854775807').area).toEqual(['9223372036854775807']);
    expect(load('?area=9223372036854775808').area).toBeNull();
  });

  test('날 없이 시각만 적힌 주소는 시각을 버린다', () => {
    expect(withoutLooseHour({ ...NO_CONDITIONS, hour: 10 }).hour).toBeNull();
    expect(withoutLooseHour({ ...NO_CONDITIONS, day: TODAY, hour: 10 }).hour).toBe(10);
  });

  test('윤년의 2월 29일은 읽고 평년의 것은 버린다', () => {
    expect(load('?day=2028-02-29').day).toBe('2028-02-29');
    expect(load('?day=2027-02-29').day).toBeNull();
  });
});

const filterOf = (search: NoticeSearch, areaIds: readonly string[] = []) => ({
  search,
  areaIds,
  items: resolveItems(search, []),
  today: TODAY
});
const inputOf = (search: Partial<typeof NO_CONDITIONS>, areaIds: readonly string[] = []) =>
  listInputOf(filterOf({ ...NO_CONDITIONS, ...search }, areaIds));

describe('조회 입력 만들기(notice-input)', () => {
  test('조건이 없으면 빈 입력이다', () => {
    expect(inputOf({})).toEqual({});
  });

  test('지역으로 거르면 지역을 모르는 공고를 빼고, 함께 보기를 켜면 남긴다', () => {
    expect(inputOf({}, ['101'])).toEqual({
      eligibilityArea: ['101'],
      eligibilityUnknown: 'exclude'
    });
    expect(inputOf({ areaUnknown: true }, ['101'])).toEqual({ eligibilityArea: ['101'] });
  });

  test('전국이면 지역 모름을 켜도 싣지 않는다 — 계약이 지역 없는 값을 거부한다', () => {
    expect(inputOf({ areaUnknown: true })).toEqual({});
  });

  test('품목 미표시는 품목을 고른 동안에만 싣고, 고른 차례가 달라도 같은 입력이다', () => {
    expect(inputOf({ itemUnknown: true })).toEqual({});
    expect(inputOf({ item: ['육류', '곡류'], itemUnknown: true })).toEqual(
      inputOf({ item: ['곡류', '육류'], itemUnknown: true })
    );
  });

  test('시각은 날과 함께일 때만 싣는다', () => {
    expect(inputOf({ hour: 10 })).toEqual({});
    expect(inputOf({ day: TODAY, hour: 10 })).toEqual({ closesOn: TODAY, closesHour: 10 });
  });

  test('요약은 목록과 같은 조건에 세어 올 날과 최근 지역을 더한다', () => {
    const filter = filterOf({ ...NO_CONDITIONS, day: '2026-12-28', rebid: true }, ['101']);
    expect(summaryInputOf(filter, ['101'])).toMatchObject({
      ...listInputOf(filter),
      facetDay: '2026-12-28',
      facetAreas: ['101']
    });
    expect(summaryInputOf(filter, [])).not.toHaveProperty('facetAreas');
  });
});
