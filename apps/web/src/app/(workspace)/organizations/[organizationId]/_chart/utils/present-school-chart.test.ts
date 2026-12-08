import { describe, expect, test } from 'bun:test';

import { ledgerRow, ledgerValue } from '@/entities/auction-ledger/__fixtures__/ledger';

import {
  gatherAuctions,
  windowMonths
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-auctions';
import { presentSchoolChart } from './present-school-chart';

describe('학교 투찰률 그래프 입력', () => {
  test('공고 하나를 점 하나로, 오래된 공고부터 고른 사업장의 내 값과 함께 넘기고 하한선 모르는 공고는 뺀다', () => {
    const input = presentSchoolChart(
      gatherAuctions([
        ledgerRow({ auctionId: '1', openedAt: '2026-11-03T02:00:00Z' }),
        ledgerRow({
          auctionId: '2',
          openedAt: '2026-12-04T02:00:00Z',
          own: { value: ledgerValue('89.4000'), belowFloor: false, won: true }
        }),
        ledgerRow({ auctionId: '3', floor: null }),
        ledgerRow({ auctionId: '4', outcome: { state: 'failed' }, businessId: '4' })
      ]),
      windowMonths({ fromMonth: '2026-01', throughMonth: '2026-12' }),
      '3',
      '칠산초등학교'
    );
    expect(input.form).toBe('notice-points');
    expect(input.months).toHaveLength(12);
    expect(
      input.notices.map((notice) => [
        notice.id,
        notice.closedOn.toString(),
        notice.winning?.value ?? null,
        notice.mine?.value ?? null,
        notice.mineWon
      ])
    ).toEqual([
      ['1', '2026-11-03', '89.400', '89.600', false],
      ['4', '2026-12-04', null, null, false],
      ['2', '2026-12-04', '89.400', '89.400', true]
    ]);
  });
});
