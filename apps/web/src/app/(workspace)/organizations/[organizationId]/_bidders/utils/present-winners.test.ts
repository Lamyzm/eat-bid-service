import { describe, expect, test } from 'bun:test';

import type { PastRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';

import { winnerLines } from './present-winners';

function row(patch: Partial<PastRow>): PastRow {
  return {
    auctionId: '1',
    href: '/auctions/1' as PastRow['href'],
    at: 0,
    dateText: '01.01',
    title: '공고',
    bidNo: null,
    base: 1,
    baseText: '1원',
    bidders: 10,
    biddersText: '10곳',
    floorRate: '90.000',
    outcome: 'awarded',
    winningText: null,
    floorText: null,
    gapPp: null,
    shownGapPp: null,
    gapText: null,
    winnerName: null,
    winnerMine: false,
    winnerKey: null,
    recent: true,
    own: {},
    results: {},
    ...patch
  };
}

describe('낙찰 업체 판 줄', () => {
  test('같은 이름이어도 업체 id가 다르면 다른 줄로 세고 낙찰 많은 순, 같으면 최근에 딴 업체 먼저다', () => {
    const lines = winnerLines([
      row({ at: 1, winnerKey: '11', winnerName: '가야축산' }),
      row({ at: 2, winnerKey: '12', winnerName: '가야축산' }),
      row({ at: 3, winnerKey: '11', winnerName: '가야축산' }),
      row({ at: 4, winnerKey: '13', winnerName: '장유푸드' })
    ]);
    expect(lines.map((line) => [line.key, line.name, line.wonCount])).toEqual([
      ['11', '가야축산', 2],
      ['13', '장유푸드', 1],
      ['12', '가야축산', 1]
    ]);
  });

  test('유찰과 누가 땄는지 모르는 낙찰은 세지 않고 이름이 없는 업체는 이름 모름으로 부른다', () => {
    const lines = winnerLines([
      row({ outcome: 'failed', winnerKey: '11', winnerName: '가야축산' }),
      row({ winnerKey: null, winnerName: '가야축산' }),
      row({ winnerKey: '14', winnerName: null })
    ]);
    expect(lines).toEqual([{ key: '14', name: '이름 모름', mine: false, wonCount: 1 }]);
  });

  test('내 사업장이 딴 공고는 계정이 부르는 이름과 표지로 낸다', () => {
    const lines = winnerLines([
      row({ at: 1, winnerKey: '7701', winnerName: '여우비축산', winnerMine: true }),
      row({ at: 2, winnerKey: '7701', winnerName: '여우비축산', winnerMine: true })
    ]);
    expect(lines).toEqual([{ key: '7701', name: '여우비축산', mine: true, wonCount: 2 }]);
  });
});
