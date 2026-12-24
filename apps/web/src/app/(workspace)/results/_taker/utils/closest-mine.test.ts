import { expect, test } from 'bun:test';

import { closestMine } from './closest-mine';

const value = (rate: string) => ({
  amount: { amount: '1000', currency: 'KRW' as const },
  rate: { value: rate, unit: 'percentage-points' as const }
});
const mine = [
  { businessId: '1', value: value('90.500'), result: 'above-floor' as const },
  { businessId: '2', value: value('89.900'), result: 'below-floor' as const },
  { businessId: '3', value: null, result: 'unknown' as const }
];

test('낙찰값보다 높든 낮든 가장 가까운 내 값을 고른다', () => {
  expect(closestMine({ mine, winning: value('90.000') } as never)?.businessId).toBe('2');
  expect(closestMine({ mine, winning: null } as never)?.businessId).toBe('1');
  expect(closestMine({ mine: mine.slice(2), winning: value('90.000') } as never)).toBeNull();
});
