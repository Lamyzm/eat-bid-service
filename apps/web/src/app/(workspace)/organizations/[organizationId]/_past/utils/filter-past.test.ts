import { describe, expect, test } from 'bun:test';

import type { PastRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { medianGap, medianGapText } from './filter-past';

function row(gapPp: string | null, shownGapPp: string | null): PastRow {
  return {
    auctionId: `${gapPp}`,
    href: '/auctions/1' as PastRow['href'],
    at: 0,
    dateText: '01-02',
    title: '공고',
    bidNo: null,
    base: 10_000_000,
    baseText: '10,000,000원',
    bidders: 10,
    biddersText: '10곳',
    floorRate: '87.745',
    outcome: gapPp === null ? 'failed' : 'awarded',
    winningText: null,
    floorText: null,
    gapPp,
    shownGapPp,
    gapText: null,
    winnerName: null,
    winnerMine: false,
    winnerKey: null,
    recent: true,
    own: {},
    results: {}
  };
}

describe('낙찰 값 가운데', () => {
  const rows = [
    row('0.1239', '0.123'),
    row('0.2007', '0.200'),
    row(null, null),
    row('0.3', '0.300')
  ];

  test('선의 자리는 끝자리까지 있는 값으로, 적는 글은 화면에 적힌 차이로 구한다', () => {
    expect(Number(medianGap(rows))).toBe(0.2007);
    expect(medianGapText(rows)).toBe('+0.200%p');
  });

  test('가운데 공고가 적힌 글만 하한선과 같으면 0으로 적지 않는다', () => {
    expect(medianGapText([row('0.0008', '0.000')])).toBe('0.001%p 미만');
    expect(medianGapText([row('0.0000', '0.000')])).toBe('0.000%p');
  });

  test('낙찰한 공고가 없으면 가운데가 없다', () => {
    expect(medianGap([row(null, null)])).toBeNull();
    expect(medianGapText([row(null, null)])).toBeNull();
  });
});
