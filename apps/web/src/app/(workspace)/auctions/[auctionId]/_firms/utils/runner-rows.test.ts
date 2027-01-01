import { describe, expect, test } from 'bun:test';

import type { SchoolBidder } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';

import { runnerRows } from './runner-rows';

const firms = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map(
  (party, index) => ({ party, name: party, wins: 20 - index, bids: 20 }) as SchoolBidder
);
const own = (supplierPartyId: string) => [{ supplierPartyId } as OwnBusiness];
const partiesOf = (businesses: readonly OwnBusiness[]) =>
  runnerRows(firms, businesses)
    .map(({ party }) => party)
    .join('');

describe('최다 낙찰 아래 줄의 차례', () => {
  test('2위부터 횟수 차례로 일곱 줄까지 선다', () => {
    for (const party of ['a', 'f', 'h', 'z']) expect(partiesOf(own(party))).toBe('bcdefgh');
  });

  test('내 사업장이 일곱 줄 아래면 마지막 줄에 서고 등수는 그대로다', () => {
    expect(partiesOf(own('j'))).toBe('bcdefgj');
    expect(runnerRows(firms, own('j')).at(-1)).toMatchObject({ rank: 10, mine: true });
  });

  test('낮은 칸에서도 남길 줄은 1위 아래에서 가장 앞선 내 사업장 하나다', () => {
    const keptOf = (parties: readonly string[]) =>
      runnerRows(firms, parties.flatMap(own))
        .filter(({ kept }) => kept)
        .map(({ party }) => party);
    expect(keptOf(['a', 'j', 'e'])).toEqual(['e']);
    expect(keptOf(['a'])).toEqual([]);
  });
});
