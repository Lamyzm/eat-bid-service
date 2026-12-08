import { describe, expect, test } from 'bun:test';

import { ledgerRow, ledgerValue } from '@/entities/auction-ledger/__fixtures__/ledger';

import { gatherAuctions } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-auctions';
import { presentSchoolNotices } from './present-school-notices';

const firms = [
  { businessId: '3', name: '오뚜기축산' },
  { businessId: '4', name: '신성유통' }
];

describe('학교 지난 공고 줄', () => {
  test('낙찰 줄은 낙찰 값과 업체 이름을, 업체 칸이 비면 이름 없음을, 칸이 없으면 모름을 낸다', () => {
    const lines = presentSchoolNotices(
      gatherAuctions([
        { ...ledgerRow({ auctionId: '1' }), winner: { name: '청솔푸드' } },
        { ...ledgerRow({ auctionId: '2' }), winner: { name: null } },
        { ...ledgerRow({ auctionId: '3' }), winner: null },
        ledgerRow({ auctionId: '4' }),
        ledgerRow({ auctionId: '5', outcome: { state: 'failed' } })
      ]),
      firms,
      2026
    );
    expect(lines.map((line) => line.outcome)).toEqual([
      { kind: 'awarded', value: '89.400', winner: { kind: 'named', name: '청솔푸드' } },
      { kind: 'awarded', value: '89.400', winner: { kind: 'named', name: null } },
      { kind: 'awarded', value: '89.400', winner: { kind: 'unknown' } },
      { kind: 'awarded', value: '89.400', winner: { kind: 'unknown' } },
      { kind: 'failed' }
    ]);
  });

  test('개찰일은 KST 날짜와 요일로, 창의 마지막 해가 아니면 해를 붙이고, 줄은 공고 상세로 간다', () => {
    const [late, early] = presentSchoolNotices(
      gatherAuctions([
        ledgerRow({ auctionId: '7', openedAt: '2026-12-03T16:00:00Z' }),
        ledgerRow({ auctionId: '8', openedAt: '2025-12-30T02:00:00Z' })
      ]),
      firms,
      2026
    );
    expect([late?.dateText, late?.weekday, late?.href]).toEqual(['12월 4일', '금', '/auctions/7']);
    expect([early?.dateText, early?.weekday]).toEqual(['2025년 12월 30일', '화']);
    expect(late?.baseAmount).toBe('1000000');
    expect(late?.floor).toBe('89.100');
  });

  test('넣은 사업장마다 내 값·상태·낙찰과 차이를 내고 넣지 않은 사업장은 뺀다', () => {
    const [line] = presentSchoolNotices(
      gatherAuctions([
        ledgerRow({ auctionId: '1', businessId: '3' }),
        ledgerRow({
          auctionId: '1',
          businessId: '4',
          own: { value: ledgerValue('88.9000'), belowFloor: true, won: false }
        })
      ]),
      [...firms, { businessId: '5', name: '청솔푸드' }],
      2026
    );
    expect(line?.own).toEqual([
      { name: '오뚜기축산', value: '89.600', state: 'above', gap: '0.200' },
      { name: '신성유통', value: '88.900', state: 'below', gap: null }
    ]);
  });
});
