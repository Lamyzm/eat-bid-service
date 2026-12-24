import type { MyResultPointWire } from '@eatbid/contracts/api/v1/me';
import { describe, expect, test } from 'bun:test';

import { countResults, latestWon, valueNotices } from './value-dots';

const rate = (value: string) => ({ value, unit: 'percentage-points' as const });
type Method = NonNullable<MyResultPointWire['mine'][number]['methods']>['k2'];

function point(
  auctionId: string,
  own: string,
  result: MyResultPointWire['result'],
  replays: readonly Method[]
): MyResultPointWire {
  return {
    auctionId,
    openedAt: '2026-12-01T02:00:00Z',
    result,
    floor: rate('90.0000'),
    winning: rate('90.2000'),
    own: rate(own),
    near: false,
    mine: replays.map((value, index) => ({
      businessId: String(index + 1),
      rate: rate(own),
      result,
      methods: { selected: value, k2: value, b0: value, v6: value }
    }))
  };
}
const value = (text: string, won: boolean, belowFloor: boolean | null = false): Method => ({
  rate: rate(text),
  won,
  belowFloor
});

describe('넣은 값과 eatbid 값의 점', () => {
  test('여러 사업장의 방식 값 가운데 낙찰한 값, 낮은 하한 위 값, 높은 하한미달 값을 차례로 고른다', () => {
    const rows = [
      point('1', '90.5000', 'above-floor', [value('90.4000', false), value('90.1000', true)]),
      point('2', '90.5000', 'above-floor', [value('90.9000', false), value('90.3000', false)]),
      point('3', '89.0000', 'below-floor', [value('89.1', false, true), value('89.9', false, true)])
    ];
    const notices = valueNotices({ rows }, 'k2');
    expect(notices.map(({ replay }) => [replay.rate, replay.result])).toEqual([
      ['90.1000', 'won'],
      ['90.3000', 'above-floor'],
      ['89.9', 'below-floor']
    ]);
    expect(countResults(notices, 'mine')).toEqual({ won: 0, 'above-floor': 2, 'below-floor': 1 });
    expect(countResults(notices, 'k2')).toEqual({ won: 1, 'above-floor': 1, 'below-floor': 1 });
  });

  test('방식의 값이나 하한과의 관계를 모르는 공고는 견주지 않는다', () => {
    const rows = [
      point('1', '90.5000', 'above-floor', [null]),
      point('2', '90.5000', 'above-floor', [value('90.1000', false, null)]),
      point('3', '90.5000', 'unknown', [value('90.1000', true)])
    ];
    expect(valueNotices({ rows }, 'k2')).toEqual([]);
  });

  test('낙찰한 공고는 늦게 개찰한 것부터 정한 수만 낸다', () => {
    const rows = ['1', '2', '3'].map((id) => point(id, '90.1000', 'won', [value('90.0', true)]));
    const won = latestWon(valueNotices({ rows }, 'k2'), 'mine', 2);
    expect(won.map(({ auctionId }) => auctionId)).toEqual(['3', '2']);
  });
});
