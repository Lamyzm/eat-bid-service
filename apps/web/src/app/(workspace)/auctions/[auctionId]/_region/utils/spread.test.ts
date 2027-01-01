import { describe, expect, test } from 'bun:test';

import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

import type { OwnMark } from '../hooks/use-own-mark';
import type { Reference } from '../hooks/use-reference';
import type { MarketShape } from './bars';
import { placePins, spreadPins } from './spread';

const market: MarketShape = { total: 200, median: '89.988', below: 50, barsOf: () => [] };
const reference: Reference = {
  rate: rateOf('88.619'),
  name: '직전 낙찰',
  than: '직전 낙찰',
  floorRate: '90'
};
const own: OwnMark = {
  kind: 'mine',
  business: '예시푸드',
  name: '넣은 값',
  rate: rateOf('88.639')
};
const pins = spreadPins(market, reference, own);
const placedIn = (width: number) => placePins(pins, { width, from: 87.8, to: 92.6 });

describe('펼친 분포의 표지', () => {
  test('낮은 값부터 서고 사업장 값은 누구의 값인지 적는다', () => {
    expect(pins.map(({ name }) => name)).toEqual(['직전 낙찰', '예시푸드 넣은 값', '가운데 값']);
  });

  test('값이 거의 같아도 이름이 겹치지 않고 줄의 차례를 지킨다', () => {
    for (const width of [300, 700, 1200]) {
      const placed = placedIn(width);
      placed.slice(1).forEach(({ label, half }, index) => {
        const before = placed[index]!;
        expect(label - half).toBeGreaterThan(before.label + before.half);
      });
      expect(placed[0]!.label - placed[0]!.half).toBeGreaterThanOrEqual(0);
      expect(placed.at(-1)!.label + placed.at(-1)!.half).toBeLessThanOrEqual(width);
    }
  });

  test('자리가 모자라면 사업장 이름을 뺀다', () => {
    expect(placedIn(260).map(({ name }) => name)).toEqual(['직전 낙찰', '넣은 값', '가운데 값']);
  });

  test('축 밖의 값은 세우지 않는다', () => {
    const low = spreadPins(market, null, { ...own, rate: rateOf('8.8') });
    expect(placePins(low, { width: 700, from: 87.8, to: 92.6 })).toHaveLength(1);
  });
});
