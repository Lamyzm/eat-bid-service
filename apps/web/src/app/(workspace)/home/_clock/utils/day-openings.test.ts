import { describe, expect, test } from 'bun:test';

import { openedRow, waitingRow } from '@/app/(workspace)/home/__fixtures__/home';
import { kst } from '@/app/(workspace)/home/__fixtures__/notices';
import { dayOpenings } from './day-openings';

const NOW = Date.parse(kst(10, 42));

describe('오늘 개찰하는 내 공고', () => {
  test('개찰한 공고는 결과로, 개찰 시각이 지났는데 명단이 없으면 명단 나오기 전으로, 남은 공고는 이른 시각부터 센다', () => {
    const read = dayOpenings(
      [
        openedRow({ auctionId: '1', openedAt: kst(10), state: { result: 'won' } }),
        waitingRow({ auctionId: '2', openedAt: kst(10, 30) }),
        waitingRow({ auctionId: '3', openedAt: kst(14) }),
        waitingRow({ auctionId: '4', openedAt: kst(11) })
      ],
      NOW
    );
    expect(read).toEqual({ results: ['won', 'roster-pending'], waiting: [kst(11), kst(14)] });
  });

  test('사업장 여럿이 함께 넣은 공고는 한 건이다', () => {
    const rows = ['1', '2'].flatMap((businessId) => [
      openedRow({ auctionId: '1', businessId, openedAt: kst(10) }),
      waitingRow({ auctionId: '2', businessId, openedAt: kst(11) })
    ]);
    expect(dayOpenings(rows, NOW)).toEqual({ results: ['above-floor'], waiting: [kst(11)] });
  });
});
