import { describe, expect, test } from 'bun:test';

import { BASIS, summaryOf, TODAY } from '@/app/(workspace)/work/__fixtures__/notices';
import {
  appliedChips,
  itemUnknownChip,
  listName,
  optionChips,
  widenedByChoice,
  widenedForNoRecord
} from './present-chips';

const NO_RECORD = { ...BASIS, recent: [] };
const labels = (summary = summaryOf()) => appliedChips(summary).map(({ label }) => label);
const applied = (key: string, summary = summaryOf()) =>
  appliedChips(summary).find((chip) => chip.key === key);

describe('걸려 있는 거름의 칩(present-chips)', () => {
  test('처음에는 최근 넣은 지역과 함께 켜진 시도 전체가 선다', () => {
    expect(labels()).toEqual(['최근 넣은 지역 김해시', '경남 전체']);
    expect(applied('recent')?.patch).toEqual({ area: [], without: [], areaUnknown: false });
    expect(applied('sidos')?.patch).toEqual({ area: null, without: ['100'] });
  });

  test('넣은 기록이 없으면 최근 넣은 지역의 칩이 없다', () => {
    expect(labels(summaryOf({}, NO_RECORD))).toEqual([]);
  });

  test('함께 켜진 시도 전체를 빼면 최근 넣은 칩이 빠지고 남은 지역이 선다', () => {
    const left = summaryOf({ without: ['100'] });
    expect(appliedChips(left)).toEqual([
      { key: 'areas', label: '경남 김해시', patch: { area: [], without: [], areaUnknown: false } }
    ]);
  });

  test('최근 넣은 지역과 상관없는 뺀 번호가 주소에 남아 있어도 칩은 그대로다', () => {
    expect(applied('recent', summaryOf({ without: ['999'] }))).toBeDefined();
  });

  test('고른 지역이 둘 이상이면 한 칩으로 묶고, 빼면 최근 넣은 지역으로 돌아간다', () => {
    expect(applied('areas', summaryOf({ area: ['102', '200'], areaUnknown: true }))).toEqual({
      key: 'areas',
      label: '경남 창원시 외 1곳',
      patch: { area: null, without: [] }
    });
  });

  test('고른 품목은 한 칩으로 묶고, 날·시각과 따로 뺄 수 있다', () => {
    const chips = appliedChips(
      summaryOf({ area: [], item: ['육류', '곡류'], day: TODAY, hour: 10 })
    );
    expect(chips.map(({ label, patch }) => [label, patch])).toEqual([
      ['육류 외\u00a01개', { item: [], itemUnknown: null }],
      ['오늘 10시 마감', { day: null, hour: null }]
    ]);
  });

  test('마지막 품목을 빼면 품목 미표시도 함께 끈다', () => {
    const summary = summaryOf({ area: [], item: ['육류'], itemUnknown: true });
    expect(applied('items', summary)?.patch).toEqual({ item: [], itemUnknown: null });
  });

  test('이름으로 찾는 중이거나 조건 판에서 켠 것도 칩으로 서고 누르면 빠진다', () => {
    const summary = summaryOf({ area: [], q: ' 가온 ', rebid: true, floor: '90' });
    expect(appliedChips(summary).map(({ label, patch }) => [label, patch])).toEqual([
      ['이름에 ‘가온’', { q: '' }],
      ['재공고', { rebid: false }],
      ['하한율 90%', { floor: null }]
    ]);
  });
});

describe('조건 판의 거름(present-chips)', () => {
  test('수는 서버가 센 그대로이고 처음에는 모두 꺼져 있다', () => {
    expect(optionChips(summaryOf()).map(({ label, count, on }) => [label, count, on])).toEqual([
      ['오늘 올라온', 7, false],
      ['재공고', 4, false],
      ['하한율 90%', 30, false],
      ['하한율 88%', 12, false],
      ['참가제한지역 모름', 5, false]
    ]);
  });

  test('지역으로 거르지 않으면 참가제한지역 모름을 따로 켤 일이 없다', () => {
    const keys = optionChips(summaryOf({ area: [] })).map(({ key }) => key);
    expect(keys).not.toContain('area-unknown');
  });

  test('품목으로 거르는 동안에만 빠진 공고의 수를 보인다', () => {
    expect(itemUnknownChip(summaryOf({ area: [] }))).toBeNull();
    expect(itemUnknownChip(summaryOf({ item: ['육류'] }))).toMatchObject({ count: 3, on: false });
  });

  test('최근 넣은 품목으로 거르는 처음 목록은 품목 미표시가 켜져 있다', () => {
    expect(itemUnknownChip(summaryOf({}, BASIS, ['육류', '가금류']))).toMatchObject({
      on: true,
      patch: { itemUnknown: false }
    });
  });
});

describe('목록의 이름(present-chips)', () => {
  test('넣은 기록이 없어 전국인 것과 사용자가 전국을 고른 것을 나눈다', () => {
    expect(widenedForNoRecord(summaryOf({}, NO_RECORD))).toBe(true);
    expect(widenedForNoRecord(summaryOf({ area: [] }, NO_RECORD))).toBe(true);
    expect(widenedForNoRecord(summaryOf({ area: ['200'] }, NO_RECORD))).toBe(false);
    expect(widenedForNoRecord(summaryOf({ area: [] }))).toBe(false);
    expect(widenedByChoice(summaryOf({ area: [] }))).toBe(true);
  });

  test('거른 목록, 고른 날, 전국을 서로 다른 이름으로 부른다', () => {
    expect(listName(summaryOf())).toBe('마감 전');
    expect(listName(summaryOf({ day: TODAY }))).toBe('오늘 마감');
    expect(listName(summaryOf({ area: [] }))).toBe('전체 공고');
    expect(listName(summaryOf({}, NO_RECORD))).toBe('전국 공고');
  });
});
