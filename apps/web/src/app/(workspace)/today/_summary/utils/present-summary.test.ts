import { describe, expect, test } from 'bun:test';

import { ledgerRow, ledgerValue } from '@/entities/auction-ledger/__fixtures__/ledger';
import { presentSummary } from './present-summary';

const empty = { unit: null, month: null, day: null, firm: null, state: null } as const;

function rows() {
  return [
    // 하한 위
    ledgerRow({ auctionId: '1' }),
    // 낙찰
    ledgerRow({
      auctionId: '2',
      own: { value: ledgerValue('89.4000'), belowFloor: false, won: true }
    }),
    // 하한미달, eatbid 값 없음
    ledgerRow({
      auctionId: '3',
      own: { value: ledgerValue('88.9000'), belowFloor: true, won: false },
      eatbid: { state: 'none', reason: 'outside-pass' }
    }),
    // 유찰
    ledgerRow({ auctionId: '4', outcome: { state: 'failed' } }),
    // 넣지 않음
    ledgerRow({ auctionId: '5', own: null })
  ];
}

describe('결과 화면 사업장 칸', () => {
  test('내가 넣은 값 칸의 합은 넣은 공고 수이고 eatbid 값 칸의 합은 값이 뜬 공고 수다', () => {
    const view = presentSummary([{ businessId: '3', name: '오뚜기축산', rows: rows() }], empty);
    const business = view.businesses[0]!;

    expect(view.total).toBe(5);
    expect(business.bid).toBe(4);
    expect(business.own.reduce((sum, chip) => sum + chip.count, 0)).toBe(business.bid);
    expect(business.valued).toBe(3);
    expect(business.eatbid.reduce((sum, cell) => sum + cell.count, 0)).toBe(business.valued);
    expect(business.won).toBe(1);
    expect(business.own.map((chip) => chip.state)).toEqual(['won', 'above', 'below', 'failed']);
  });

  test('칸을 누르면 그 사업장과 상태가 주소에 들고 다시 누르면 빠진다', () => {
    const first = presentSummary([{ businessId: '3', name: '오뚜기축산', rows: rows() }], empty);
    const won = first.businesses[0]!.own.find((chip) => chip.state === 'won')!;
    expect(won.href).toBe('/today?firm=3&state=won');
    expect(won.pressed).toBe(false);
    expect(first.filter).toBeNull();

    const pressed = presentSummary([{ businessId: '3', name: '오뚜기축산', rows: rows() }], {
      ...empty,
      firm: '3',
      state: 'won'
    });
    const again = pressed.businesses[0]!.own.find((chip) => chip.state === 'won')!;
    expect(again.pressed).toBe(true);
    expect(again.href).toBe('/today');
    expect(pressed.filter).toEqual({ name: '오뚜기축산', state: 'won' });
  });
});
