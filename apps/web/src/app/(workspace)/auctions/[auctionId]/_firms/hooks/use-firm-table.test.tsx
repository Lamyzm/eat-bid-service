import { expect, test } from 'bun:test';
import { renderHook } from '@testing-library/react';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import type { FirmSort } from '../utils/firm-rows';
import { useFirmTable } from './use-firm-table';

const firm = (party: string, wins: number, bids: number) => ({
  party,
  name: party,
  wins,
  bids,
  above: null
});
const ROUND = { auctionId: '1', month: 11, monthDay: '11월 20일', items: [], points: null };
const SOURCE = {
  firms: [firm('가', 3, 4), firm('나', 1, 9), firm('다', 2, 2)],
  businesses: [],
  ranked: [ROUND] as unknown as readonly Round[]
};

test('순서를 바꾸면 줄의 차례만 달라지고 줄과 열은 그대로라 이미 그린 줄이 다시 그려지지 않는다', () => {
  const { result, rerender } = renderHook(
    ({ sort }: { sort: FirmSort }) => useFirmTable(SOURCE, { sort, several: true }),
    { initialProps: { sort: 'wins' } }
  );
  const before = result.current;
  rerender({ sort: 'bids' });
  const after = result.current;
  expect(after.rows.map(({ party }) => party)).toEqual(['나', '가', '다']);
  expect(after.columns).toBe(before.columns);
  for (const row of after.rows) expect(before.rows.includes(row), row.party).toBe(true);
});
