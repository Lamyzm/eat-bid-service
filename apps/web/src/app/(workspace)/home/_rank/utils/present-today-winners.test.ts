import { describe, expect, test } from 'bun:test';

import type { TodayWinnersRead } from '@/api/intake';

import { todayWinnersView } from './present-today-winners';

const read = (winners: TodayWinnersRead['winners']) => ({ winners }) as TodayWinnersRead;

describe('오늘 전국 낙찰 1위 칸', () => {
  test('1위의 건수를 오늘 나온 결과 수와 함께 말하고, 아래 줄은 서버가 매긴 순위를 그대로 쓴다', () => {
    const view = todayWinnersView(
      read({
        results: 340,
        awarded: 331,
        top: [
          { rank: 1, supplierPartyId: '7001', name: '주식회사 가나푸드', auctionCount: 8 },
          { rank: 2, supplierPartyId: '7002', name: '해들푸드', auctionCount: 4 },
          { rank: 2, supplierPartyId: '7003', name: null, auctionCount: 4 }
        ]
      }),
      []
    );
    if (view.kind !== 'ranked') throw new Error('순위 칸이 아니다');
    expect(view.first).toBe('가나푸드');
    expect(view.caption).toBe('개찰 결과 340건 중 8건 낙찰');
    expect(view.rows.map(({ rank, name, share }) => [rank, name, share])).toEqual([
      [2, '해들푸드', 0.5],
      [2, '이름 없는 업체', 0.5]
    ]);
  });

  test('건수가 같은 1위가 또 있으면 공동 1위라고 말한다', () => {
    const view = todayWinnersView(
      read({
        results: 340,
        awarded: 331,
        top: [
          { rank: 1, supplierPartyId: '7001', name: '가나푸드', auctionCount: 8 },
          { rank: 1, supplierPartyId: '7002', name: '해들푸드', auctionCount: 8 },
          { rank: 3, supplierPartyId: '7003', name: '다라유통', auctionCount: 4 }
        ]
      }),
      []
    );
    if (view.kind !== 'ranked') throw new Error('순위 칸이 아니다');
    expect(view.caption).toBe('공동 1위, 개찰 결과 340건 중 8건 낙찰');
    expect(view.rows.map(({ rank, name, share }) => [rank, name, share])).toEqual([
      [1, '해들푸드', 1],
      [3, '다라유통', 0.5]
    ]);
  });

  test('낙찰 업체가 정해진 결과가 없으면 순위를 지어내지 않고, 개찰이 끝나면 나온다고 말한다', () => {
    const expected = { kind: 'no-results', caption: '개찰이 끝나면 나와요' } as const;
    expect(todayWinnersView(read({ results: 0, awarded: 0, top: [] }), [])).toEqual(expected);
    expect(todayWinnersView(read({ results: 3, awarded: 0, top: [] }), ['results'])).toEqual(
      expected
    );
  });

  test('수집이 늦어 오늘 결과를 하나도 못 읽었으면 개찰이 끝나지 않은 것처럼 말하지 않는다', () => {
    expect(todayWinnersView(read({ results: 0, awarded: 0, top: [] }), ['results'])).toEqual({
      kind: 'no-results',
      caption: '들어온 결과가 아직 없어요'
    });
  });
});
