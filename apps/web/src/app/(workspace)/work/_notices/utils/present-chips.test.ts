import { describe, expect, test } from 'bun:test';

import { BASIS, summaryOf, TODAY } from '@/app/(workspace)/work/__fixtures__/notices';
import { conditionChips, filterChips, includeChips, widenedForNoRecord } from './present-chips';

const byKey = (summary = summaryOf()) =>
  Object.fromEntries(filterChips(summary).map((chip) => [chip.key, chip]));

describe('거름 칩(present-chips)', () => {
  test('칩의 수는 서버가 센 그대로이고 처음에는 최근 넣은 지역만 켜져 있다', () => {
    const chips = filterChips(summaryOf());
    expect(chips.map(({ label, count, on }) => [label, count, on])).toEqual([
      ['최근 넣은 지역 김해시', 24, true],
      ['오늘 올라온', 7, false],
      ['재공고', 4, false],
      ['하한율 90%', 30, false],
      ['하한율 88%', 12, false]
    ]);
  });

  test('최근 넣은 지역을 끄면 전국이고, 다른 지역을 고른 뒤 누르면 처음으로 돌아온다', () => {
    expect(byKey().recent?.patch).toMatchObject({ area: [] });
    expect(byKey(summaryOf({ area: ['200'] })).recent).toMatchObject({
      on: false,
      patch: { area: null, without: [] }
    });
  });

  test('넣은 기록이 없으면 최근 넣은 칩이 없다', () => {
    expect(byKey(summaryOf({}, { ...BASIS, recent: [] })).recent).toBeUndefined();
  });

  test('함께 켜진 시도 전체를 빼면 최근 넣은 칩은 꺼지고 남은 지역이 조건으로 선다', () => {
    const left = summaryOf({ without: ['100'] });
    expect(byKey(left).recent).toMatchObject({ on: false, patch: { area: null, without: [] } });
    expect(conditionChips(left)).toEqual([
      { key: 'areas', label: '경남 김해시', patch: { area: [], without: [], areaUnknown: false } }
    ]);
  });

  test('최근 넣은 지역과 상관없는 뺀 번호가 주소에 남아 있어도 칩은 켜져 있다', () => {
    expect(byKey(summaryOf({ without: ['999'] })).recent?.on).toBe(true);
  });

  test('넣은 기록이 없어 전국인 것과 사용자가 전국을 고른 것을 가른다', () => {
    const none = { ...BASIS, recent: [] };
    expect(widenedForNoRecord(summaryOf({}, none))).toBe(true);
    expect(widenedForNoRecord(summaryOf({ area: [] }, none))).toBe(true);
    expect(widenedForNoRecord(summaryOf({ area: ['200'] }, none))).toBe(false);
    expect(widenedForNoRecord(summaryOf({ area: [] }))).toBe(false);
  });

  test('지역이나 품목으로 거르는 동안에만 빠진 공고의 수를 보인다', () => {
    expect(
      includeChips(summaryOf({ item: ['육류'] })).map(({ label, count }) => [label, count])
    ).toEqual([
      ['참가제한지역 모름', 5],
      ['품목 미표시', 3]
    ]);
    expect(includeChips(summaryOf({ area: [] }))).toEqual([]);
  });

  test('지역 모름까지 센 응답에서는 최근 넣은 지역의 수에서 그 수를 뺀다', () => {
    expect(byKey(summaryOf({ area: [] })).recent?.count).toBe(19);
    expect(byKey(summaryOf({ areaUnknown: true })).recent?.count).toBe(19);
    expect(byKey().recent?.count).toBe(24);
  });

  test('고른 지역이 둘 이상이면 한 칩으로 묶고, 빼면 최근 넣은 지역으로 돌아간다', () => {
    const picked = summaryOf({ area: ['102', '200'], areaUnknown: true });
    expect(conditionChips(picked)[0]).toEqual({
      key: 'areas',
      label: '경남 창원시 외 1곳',
      patch: { area: null, without: [] }
    });
  });

  test('마지막 품목을 빼면 품목 미표시도 함께 끈다', () => {
    const [chip] = conditionChips(summaryOf({ area: [], item: ['육류'], itemUnknown: true }));
    expect(chip?.patch).toEqual({ item: [], itemUnknown: null });
  });

  test('최근 넣은 품목으로 거르는 처음 목록은 그 품목을 조건으로 보이고 품목 미표시가 켜져 있다', () => {
    const first = summaryOf({}, BASIS, ['육류', '가금류']);
    expect(conditionChips(first).at(-1)).toEqual({
      key: 'items',
      label: '육류 외\u00a01개',
      patch: { item: [], itemUnknown: null }
    });
    expect(includeChips(first).at(-1)).toMatchObject({
      key: 'item-unknown',
      on: true,
      patch: { itemUnknown: false }
    });
  });

  test('함께 켜진 시도 전체를 조건으로 보이고 누르면 빠진다', () => {
    expect(conditionChips(summaryOf())).toEqual([
      { key: 'sidos', label: '경남 전체', patch: { area: null, without: ['100'] } }
    ]);
  });

  test('고른 품목은 한 칩으로 묶고, 날·시각과 따로 뺄 수 있다', () => {
    const chips = conditionChips(
      summaryOf({ area: [], item: ['육류', '곡류'], day: TODAY, hour: 10 })
    );
    expect(chips.map(({ label, patch }) => [label, patch])).toEqual([
      ['육류 외\u00a01개', { item: [], itemUnknown: null }],
      ['오늘 10시 마감', { day: null, hour: null }]
    ]);
  });
});
