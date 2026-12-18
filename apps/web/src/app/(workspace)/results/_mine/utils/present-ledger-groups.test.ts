import { describe, expect, test } from 'bun:test';

import { RESULTS_TODAY, myLedgerRows } from '@/app/(workspace)/results/__fixtures__/my-results';

import { presentAuctions } from './present-auction';
import { groupByDay, groupByResult } from './present-ledger-groups';

const auctions = presentAuctions(
  myLedgerRows(['101', '102', '103', '104']),
  (id) => `사업장 ${id}`
);

describe('결과 묶음', () => {
  test('개찰일로 묶으면 최근 날이 먼저이고 오늘 머리는 오늘을 붙인다', () => {
    const groups = groupByDay(auctions, RESULTS_TODAY);
    expect(groups[0]?.title).toBe('오늘 12-14 (월)');
    expect(groups[1]?.title).toBe('12-11 (금)');
  });

  test('날 묶음 머리의 갈래 수 합은 그 날 공고 수와 같다', () => {
    for (const group of groupByDay(auctions, RESULTS_TODAY)) {
      const sum = group.note
        .split(' · ')
        .filter((part) => part !== '')
        .reduce((total, part) => total + Number(part.split(' ').at(-1)), 0);
      expect(`${sum}건`).toBe(group.count);
    }
  });

  test('결과로 묶으면 결과 차례이고 하한 위는 낙찰과 차이가 작은 순이다', () => {
    const groups = groupByResult(auctions);
    expect(groups.map((group) => group.title)).toEqual([
      '낙찰',
      '하한 위',
      '하한미달',
      '유찰',
      '결과 모름',
      '명단 대기'
    ]);
    const above = groups.find((group) => group.key === 'above-floor');
    expect(above?.note).toBe('낙찰과 차이가 작은 순');
    const gaps = (above?.auctions ?? []).map((auction) =>
      Math.min(
        ...auction.businesses.flatMap((line) =>
          line.result === 'above-floor' && line.gap !== null
            ? [Math.abs(Number.parseFloat(line.gap.text.replace('−', '-')))]
            : []
        )
      )
    );
    expect(gaps).toEqual(gaps.toSorted((left, right) => left - right));
  });
});
