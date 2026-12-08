import { describe, expect, test } from 'bun:test';

import { ledgerRow, ledgerValue } from '@/entities/auction-ledger/__fixtures__/ledger';
import { compareLedger } from '@/entities/auction-ledger/utils/ledger-score';

import { basisWindow, presentBasis } from './present-basis';

describe('사업장 값 근거 줄', () => {
  test('진행 중인 달을 빼고 그 앞 석 달을 읽는다', () => {
    expect(basisWindow('2026-12-07')).toEqual({ fromMonth: '2026-09', throughMonth: '2026-11' });
    expect(basisWindow('2027-01-02')).toEqual({ fromMonth: '2026-10', throughMonth: '2026-12' });
  });

  test('결과 화면 성적 띠와 같은 장부 규칙으로 석 달 안 줄만 센다', () => {
    const rows = [
      ledgerRow({ auctionId: '1', openedMonth: '2026-11' }),
      ledgerRow({
        auctionId: '2',
        openedMonth: '2026-10',
        own: { value: ledgerValue('89.4000'), belowFloor: false, won: true }
      }),
      ledgerRow({ auctionId: '3', openedMonth: '2026-12' }),
      ledgerRow({ auctionId: '4', openedMonth: '2026-08' })
    ];
    const view = presentBasis([{ businessId: '3', name: '오뚜기축산', rows }], '2026-12-07');
    expect(view.rangeText).toBe('9~11월');
    const { compared, mine, ours } = compareLedger(
      rows,
      new Set(['2026-09', '2026-10', '2026-11'])
    );
    expect(view.businesses).toEqual([
      { businessId: '3', name: '오뚜기축산', compared, mine, ours }
    ]);
    expect(view.businesses[0]).toMatchObject({ compared: 2, mine: 1 });
  });
});
