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
    shownGapPp: gapPp,
    gapText: `+${gapPp}%p`,
    winnerName: null,
    winnerMine: false,
    winnerKey: null,
    recent: true,
    own:
      ownGap === null
        ? {}
        : {
            biz: {
              valueText: '89.900%',
              gapPp: ownGap,
              shownGapPp: ownGap,
              mark: null,
              below: false
            }
          },
    results: {}
  };
}

const awarded = [row('a', '0.1'), row('b', '0.2', '0.05'), row('c', '0.3', '0.32')];

describe('학교 지난 공고 범례(pastLegendEntries)', () => {
  test('공고별 점은 낙찰 값·내 값·낙찰 값 가운데 세 줄이고 이름에 사업장 이름을 넣지 않는다', () => {
    const rows = pastLegendEntries({
      view: 'dots',
      awarded,
      businessId: 'biz',
      medianText: '+0.200%p'
    });
    expect(rows.map((entry) => [entry.name, entry.value])).toEqual([
      ['낙찰 값', '3건'],
      ['내 값', '2건'],
      ['낙찰 값 가운데', '+0.200%p']
    ]);
  });

  test('차이 보기는 넣은 공고만 세어 첫 줄 이름에 분모를 드러내고, 차이는 가운데를 짓지 않고 짚기 전에는 비워 둔다', () => {
    const rows = pastLegendEntries({
      view: 'gap',
      awarded,
      businessId: 'biz',
      medianText: '+0.200%p'
    });
    expect(rows.map((entry) => [entry.id, entry.name, entry.value])).toEqual([
      ['award', '넣은 공고의 낙찰 값', '2건'],
      ['own', '내 값', '2건'],
      ['diff', '차이', '–']
    ]);
  });

  test('고른 사업장이 넣은 공고가 없으면 내 값 줄을 두지 않는다', () => {
    const rows = pastLegendEntries({ view: 'dots', awarded, businessId: null, medianText: null });
    expect(rows.map((entry) => entry.id)).toEqual(['award']);
  });
});

describe('짚은 공고의 범례 값(pastPicked)', () => {
  test('짚은 공고의 낙찰 값과 내 값을 하한선과의 차 %p로, 둘의 차이를 내 값 빼기 낙찰 값으로 낸다', () => {
    expect(pastPicked(row('b', '0.2', '0.05'), 'biz')).toEqual({
      award: '+0.200%p',
      own: '+0.050%p',
      diff: '−0.150%p'
    });
  });

  test('셋째 자리 아래가 있는 값은 화면에 적힌 두 값을 뺀 차이를 적는다', () => {
    const base = row('b', '0.2007', '0.0509');
    const own = base.own.biz;
    if (own === undefined) throw new Error('고른 사업장의 값이 있어야 한다');
    const picked = {
      ...base,
      shownGapPp: '0.200',
      own: { biz: { ...own, shownGapPp: '0.051' } }
    };
    // 그림의 자리에 쓰는 값으로 적으면 +0.201%p, +0.051%p, −0.150%p가 된다.
    expect(pastPicked(picked, 'biz')).toEqual({
      award: '+0.200%p',
      own: '+0.051%p',
      diff: '−0.149%p'
    });
  });

  test('적힌 글만 하한선과 같은 값은 0으로 적지 않는다', () => {
    const base = row('b', '0.0008', '0.0003');
    const own = base.own.biz;
    if (own === undefined) throw new Error('고른 사업장의 값이 있어야 한다');
    const picked = {
      ...base,
      shownGapPp: '0.000',
      own: { biz: { ...own, shownGapPp: '0.000' } }
    };
    expect(pastPicked(picked, 'biz')).toEqual({
      award: '0.001%p 미만',
      own: '0.001%p 미만',
      diff: '0.001%p 미만'
    });
  });

  test('내 값이 없는 공고는 내 값 줄을 기본 값으로 둔다', () => {
    expect(pastPicked(row('a', '0.1'), 'biz')).toEqual({ award: '+0.100%p' });
  });
});
