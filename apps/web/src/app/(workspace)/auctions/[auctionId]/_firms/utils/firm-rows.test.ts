import { describe, expect, test } from 'bun:test';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { firmPlace, firmRows, listedFirms } from './firm-rows';

describe('업체의 등수', () => {
  test('명단을 읽지 못한 공고는 안 넣었다고 하지 않고 모른다고 한다', () => {
    expect(firmPlace({ points: null } as unknown as Round, '91')).toEqual({ kind: 'unknown' });
  });

  test('명단에 없는 업체는 넣지 않은 것이다', () => {
    expect(firmPlace({ points: [] } as unknown as Round, '91')).toEqual({ kind: 'absent' });
  });
});

describe('업체 표의 순서', () => {
  const firm = (party: string, wins: number, bids: number) => ({
    party,
    name: party,
    wins,
    bids,
    above: null
  });
  const rows = firmRows([firm('가', 3, 4), firm('나', 1, 9), firm('다', 2, 2)], [], []);

  test('낙찰 많은 순과 자주 넣은 순으로 세운다', () => {
    expect(listedFirms(rows, 'wins').map(({ party }) => party)).toEqual(['가', '다', '나']);
    expect(listedFirms(rows, 'bids').map(({ party }) => party)).toEqual(['나', '가', '다']);
  });

  test('순서를 바꿔도 줄 자체는 새로 만들지 않아 표가 다시 그리지 않는다', () => {
    const byWins = listedFirms(rows, 'wins');
    for (const row of listedFirms(rows, 'bids')) expect(byWins.includes(row)).toBe(true);
  });
});
