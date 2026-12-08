import { describe, expect, test } from 'bun:test';

import type { BusinessValueRow } from '@/app/(workspace)/auctions/[auctionId]/_values/utils/present-values';
import { presentPlace } from './present-place';

const rows: BusinessValueRow[] = [
  {
    businessId: '3',
    name: '오뚜기축산',
    eatbid: { kind: 'value', rate: '89.300', won: null, state: 'won', note: null },
    own: { kind: 'value', rate: '89.600', won: null, state: 'above', note: null }
  }
];

describe('값이 놓인 자리', () => {
  test('개찰 전에는 하한선을 그리지 않는다', () => {
    const view = presentPlace({
      phase: 'before-open',
      rows,
      floor: '89.100',
      winning: null,
      winnerName: null
    });
    expect(view?.floor).toBeNull();
  });

  test('모든 표지는 0~100 안에 있고 값 순서대로 놓인다', () => {
    const view = presentPlace({
      phase: 'awarded',
      rows,
      floor: '89.100',
      winning: '89.400',
      winnerName: '합성 업체 2'
    });
    if (view === null) throw new Error('그림이 있어야 한다.');
    const floor = view.floor?.pos ?? -1;
    const winning = view.winning?.pos ?? -1;
    const [own, eatbid] = view.groups[0]?.marks.map((mark) => mark.pos) ?? [];
    expect(floor).toBeGreaterThan(0);
    expect(floor).toBeLessThan(eatbid ?? 0);
    expect(eatbid).toBeLessThan(winning);
    expect(winning).toBeLessThan(own ?? 0);
    expect(own).toBeLessThan(100);
    expect(view.winning?.text).toBe('89.400% · 합성 업체 2');
  });

  test('값이 하나도 없으면 그림을 내지 않는다', () => {
    expect(
      presentPlace({
        phase: 'awarded',
        rows: [
          { businessId: '3', name: 'a', eatbid: { kind: 'unknown' }, own: { kind: 'not-bid' } }
        ],
        floor: '89.100',
        winning: '89.400',
        winnerName: null
      })
    ).toBeNull();
  });
});
