import { describe, expect, test } from 'bun:test';

import type { RosterEntry } from '@/app/(workspace)/auctions/[auctionId]/_utils/auction-outcome';
import { presentRoster, type RosterItem, type RosterLine } from './present-roster';

function entry(index: number, rate: string, state: RosterEntry['state']): RosterEntry {
  return {
    key: `${index}`,
    rank: index + 1,
    supplierPartyId: `${9000 + index}`,
    name: `합성 업체 ${index + 1}`,
    rate,
    state
  };
}

function lines(items: readonly RosterItem[]): RosterLine[] {
  return items.filter((item): item is RosterLine => item.kind === 'line');
}

describe('명단 표 줄', () => {
  test('하한미달이 앞에 모여 있으면 하한선 구분 줄을 그 경계에 둔다', () => {
    const view = presentRoster({
      entries: [
        entry(0, '88.9000', 'below'),
        entry(1, '89.4000', 'won'),
        entry(2, '89.6000', 'above')
      ],
      mineSuppliers: new Set(),
      baseAmount: '1000000.00',
      floor: '89.1000',
      winning: '89.4000'
    });
    expect(view.items.map((item) => item.kind)).toEqual(['line', 'floor', 'line', 'line']);
    expect(view.items[1]).toMatchObject({ text: '하한선 89.100%' });
  });

  test('낙찰과 차이는 하한 위 줄에만 쓰고 원 금액은 장부와 같은 올림이다', () => {
    const view = presentRoster({
      entries: [
        entry(0, '88.9000', 'below'),
        entry(1, '89.4000', 'won'),
        entry(2, '89.6045', 'above')
      ],
      mineSuppliers: new Set(['9002']),
      baseAmount: '2761700.00',
      floor: '89.1000',
      winning: '89.4000'
    });
    expect(lines(view.items).map((line) => [line.rate, line.won, line.gap, line.mine])).toEqual([
      ['88.900', '2,455,152원', null, false],
      ['89.400', '2,468,960원', null, false],
      ['89.605', '2,474,608원', '+0.205%p', true]
    ]);
  });

  test('순위가 투찰률 순이 아니면 거짓 경계가 되므로 구분 줄을 두지 않는다', () => {
    const view = presentRoster({
      entries: [
        entry(0, '88.9000', 'below'),
        entry(1, '89.4000', 'won'),
        entry(2, '88.8000', 'below')
      ],
      mineSuppliers: new Set(),
      baseAmount: '1000000.00',
      floor: '89.1000',
      winning: '89.4000'
    });
    expect(view.items.some((item) => item.kind === 'floor')).toBe(false);
  });

  test('긴 명단은 하한 가까운 셋·낙찰과 뒤 다섯·내 사업장만 펴 두고 나머지를 순위 구간으로 접는다', () => {
    const entries = [
      ...Array.from({ length: 10 }, (_unused, index) => entry(index, '88.0000', 'below')),
      entry(10, '89.2000', 'won'),
      ...Array.from({ length: 14 }, (_unused, index) => entry(11 + index, '89.5000', 'above'))
    ];
    const view = presentRoster({
      entries,
      mineSuppliers: new Set(['9023']),
      baseAmount: '1000000.00',
      floor: '89.1000',
      winning: '89.2000'
    });
    expect(view.count).toBe(25);
    const folds = view.items.filter((item) => item.kind === 'fold');
    expect(folds.map((fold) => fold.text)).toEqual([
      '개찰 순위 1~7위 7곳',
      '개찰 순위 17~23위 7곳',
      '개찰 순위 25위 1곳'
    ]);
    expect(lines(view.items).map((line) => line.rankText)).toEqual([
      '8',
      '9',
      '10',
      '11',
      '12',
      '13',
      '14',
      '15',
      '16',
      '24'
    ]);
  });
});
