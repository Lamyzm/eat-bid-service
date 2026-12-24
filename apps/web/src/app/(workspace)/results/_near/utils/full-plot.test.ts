import { expect, test } from 'bun:test';

import type { MyResultPointWire } from '@eatbid/contracts/api/v1/me';

import { fullRows, orderedRows, PLOT_SCALE, withinReach } from './full-plot';

const rate = (value: string) => ({ value, unit: 'percentage-points' as const });

type Mine = MyResultPointWire['mine'][number];
type Method = NonNullable<NonNullable<Mine['methods']>['k2']>;
const priced = (value: string, belowFloor: boolean): Method => ({
  rate: rate(value),
  won: false,
  belowFloor
});

function point(auctionId: string, mine: readonly Mine[]): MyResultPointWire {
  return {
    auctionId,
    openedAt: '2026-11-03T02:00:00Z',
    result: 'above-floor',
    floor: rate('89.9000'),
    winning: rate('90.0000'),
    own: null,
    near: false,
    mine: [...mine]
  };
}
const mineAt = (value: string, result: Mine['result']): Mine => ({
  businessId: '7',
  rate: rate(value),
  result
});

test('사업장이 여럿이어도 같은 방식의 같은 값은 한 번만 찍는다', () => {
  const methods = { selected: null, k2: priced('90.2000', false), b0: null, v6: null };
  const [row] = fullRows({
    rows: [
      point('1', [
        { ...mineAt('90.5', 'above-floor'), methods },
        { ...mineAt('90.7', 'above-floor'), businessId: '8', methods }
      ])
    ]
  });
  expect(row!.methods.k2).toHaveLength(1);
  expect(row!.methods.k2[0]!.gap).toBeCloseTo(0.2);
  expect(row!.methods.b0).toEqual([]);
  expect(row!.marks).toHaveLength(2);
});

test('가까운 순은 낙찰, 하한 위에서 가까운 값, 하한미달 차례다', () => {
  const rows = fullRows({
    rows: [
      point('미달', [mineAt('89.8000', 'below-floor')]),
      point('멀다', [mineAt('91.0000', 'above-floor')]),
      point('낙찰', [mineAt('90.0000', 'won')]),
      point('가깝다', [mineAt('90.0100', 'above-floor'), mineAt('89.0000', 'below-floor')])
    ]
  });
  const ids = (order: 'day' | 'near') => orderedRows(rows, order).map(({ auctionId }) => auctionId);
  expect(ids('near')).toEqual(['낙찰', '가깝다', '멀다', '미달']);
  expect(ids('day')).toEqual(['미달', '멀다', '낙찰', '가깝다']);
  const kept = withinReach(rows, PLOT_SCALE['0.5']).map(({ auctionId }) => auctionId);
  expect(kept).toEqual(['미달', '낙찰', '가깝다']);
});

test('세로 눈금은 배율을 넷으로 나누고 가운데가 낙찰값이다', () => {
  expect(PLOT_SCALE['2'].ticks.map(({ label }) => label)).toEqual([
    '+2',
    '+1',
    '낙찰값',
    '−1',
    '−2'
  ]);
  expect(PLOT_SCALE['0.1'].ticks.map(({ label }) => label)).toEqual([
    '+0.10',
    '+0.05',
    '낙찰값',
    '−0.05',
    '−0.10'
  ]);
});
