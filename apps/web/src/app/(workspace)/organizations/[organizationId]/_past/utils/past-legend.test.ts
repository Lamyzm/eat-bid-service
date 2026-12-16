import { describe, expect, test } from 'bun:test';

import type { PastRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { pastLegendEntries, pastPicked } from './past-legend';

function row(id: string, gapPp: string, ownGap: string | null = null): PastRow {
  return {
    auctionId: id,
    href: `/auctions/${id}` as PastRow['href'],
    at: 0,
    dateText: '01-02',
    title: '공고',
    bidNo: null,
    base: 10_000_000,
    baseText: '10,000,000원',
    bidders: 10,
    biddersText: '10곳',
    floorRate: '87.745',
    outcome: 'awarded',
    winningText: '88.000%',
    floorText: '87.745%',
    gapPp,
    gapText: `+${gapPp}%p`,
    winnerName: null,
    winnerMine: false,
    recent: true,
    own:
      ownGap === null
        ? {}
        : { biz: { valueText: '89.900%', gapPp: ownGap, mark: null, below: false } },
    results: {}
  };
}

const awarded = [row('a', '0.1'), row('b', '0.2', '0.05'), row('c', '0.3', '0.32')];

describe('학교 지난 공고 범례(pastLegendEntries)', () => {
  test('공고별 점은 낙찰 값·내 값·가운데 세 줄이고 이름에 사업장 이름을 넣지 않는다', () => {
    const rows = pastLegendEntries({
      view: 'dots',
      awarded,
      businessId: 'biz',
      medianPp: '0.2'
    });
    expect(rows.map((entry) => [entry.name, entry.value])).toEqual([
      ['낙찰 값', '3건'],
      ['내 값', '2건'],
      ['가운데', '+0.200%p']
    ]);
  });

  test('차이 보기는 넣은 공고만 세고 낙찰 값 가운데 대신 차이 가운데를 적는다', () => {
    const rows = pastLegendEntries({ view: 'gap', awarded, businessId: 'biz', medianPp: '0.2' });
    expect(rows.map((entry) => entry.id)).toEqual(['award', 'own', 'diff']);
    expect(rows[0]?.value).toBe('2건');
    expect(rows[2]?.name).toBe('차이 가운데');
  });

  test('고른 사업장이 넣은 공고가 없으면 내 값 줄을 두지 않는다', () => {
    const rows = pastLegendEntries({ view: 'dots', awarded, businessId: null, medianPp: null });
    expect(rows.map((entry) => entry.id)).toEqual(['award']);
  });
});

describe('짚은 공고의 범례 값(pastPicked)', () => {
  test('짚은 공고의 낙찰 값과 내 값을 하한선과의 차 %p로 낸다', () => {
    expect(pastPicked(row('b', '0.2', '0.05'), 'biz')).toEqual({
      award: '+0.200%p',
      own: '+0.050%p'
    });
  });

  test('내 값이 없는 공고는 내 값 줄을 기본 값으로 둔다', () => {
    expect(pastPicked(row('a', '0.1'), 'biz')).toEqual({ award: '+0.100%p' });
  });
});
