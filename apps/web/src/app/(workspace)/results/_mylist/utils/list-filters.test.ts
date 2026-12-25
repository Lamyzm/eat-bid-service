import { describe, expect, test } from 'bun:test';

import { auctionFilter, listChips } from './list-filters';

const counts = {
  total: 402,
  won: 27,
  aboveFloor: 309,
  belowFloor: 58,
  failed: 5,
  unknown: 2,
  rosterPending: 1
};
const compare = [
  { method: 'selected' as const, compared: 360, replayOnly: 20, mineOnly: 16, both: 11 },
  { method: 'k2' as const, compared: 360, replayOnly: 21, mineOnly: 17, both: 10 }
];
const options = {
  period: { ...counts, entered: counts.total },
  periodDiffers: 38,
  method: 'k2',
  picked: 'all'
} as const;

describe('넣은 공고의 거름 칩', () => {
  test('결과가 달라진 공고는 고른 방식의 두 갈래를 더한다', () => {
    expect(listChips({ counts, compare }, options)).toContainEqual({
      value: 'differs',
      label: '결과가 달라진 공고',
      count: 38,
      countBeforeSearch: 38
    });
  });

  test('전체와 결과가 달라진 공고를 뺀 칩의 합이 전체와 같다', () => {
    const [all, ...rest] = listChips({ counts, compare }, options);
    const results = rest.filter(({ value }) => value !== 'differs');
    expect(results.map(({ label }) => label)).toEqual([
      '낙찰',
      '하한 위',
      '하한미달',
      '명단 나오기 전',
      '유찰',
      '결과 모름'
    ]);
    expect(results.reduce((sum, { count }) => sum + (count ?? 0), 0)).toBe(all?.count ?? -1);
  });

  test('유찰·결과 모름·명단 나오기 전은 기간에 0건이면 숨기고, 골라 둔 칩은 남긴다', () => {
    const none = { ...counts, failed: 0, unknown: 0, rosterPending: 0 };
    const values = (picked: 'all' | 'failed') =>
      listChips(
        { counts: none, compare },
        { ...options, period: { ...none, entered: none.total }, picked }
      ).map(({ value }) => value);
    expect(values('all')).toEqual(['all', 'won', 'above-floor', 'below-floor', 'differs']);
    expect(values('failed')).toContain('failed');
  });

  test('기간에 있는 유찰·결과 모름·명단 나오기 전은 찾기로 0건이 되어도 0으로 남는다', () => {
    const found = { ...counts, total: 19, failed: 0, unknown: 0, rosterPending: 0 };
    const chips = listChips({ counts: found, compare }, options);
    expect(chips.map(({ value }) => value)).toEqual(
      listChips({ counts, compare }, options).map(({ value }) => value)
    );
    expect(chips.find(({ value }) => value === 'failed')?.count).toBe(0);
    // 수가 줄어도 찾기 전의 자릿수만큼 자리를 지킨다.
    expect(chips.find(({ value }) => value === 'all')).toMatchObject({
      count: 19,
      countBeforeSearch: 402
    });
  });

  test('아직 세지 못했으면 건수가 비어 있다', () => {
    const chips = listChips({ counts: undefined, compare: undefined }, options);
    expect(chips.every(({ count }) => count === null)).toBe(true);
  });

  test('결과가 달라진 공고만 고른 방식을 함께 묻는다', () => {
    expect(auctionFilter('won', 'v6')).toEqual({ kind: 'result', result: 'won' });
    expect(auctionFilter('differs', 'v6')).toEqual({
      kind: 'compare',
      compare: 'differs',
      method: 'v6'
    });
  });
});
