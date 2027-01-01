import { describe, expect, test } from 'bun:test';

import type { SchoolBidder } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';

import { runnerRows } from './runner-rows';

const firms = ['a', 'b', 'c', 'd', 'e', 'f'].map(
  (party, index) => ({ party, name: party, wins: 9 - index, bids: 20 }) as SchoolBidder
);
const own = (supplierPartyId: string) => [{ supplierPartyId } as OwnBusiness];
const partiesOf = (businesses: readonly OwnBusiness[]) =>
  runnerRows(firms, businesses).map(({ party }) => party);

describe('최다 낙찰 아래 줄의 차례', () => {
  test('내 사업장이 넷째 줄 아래면 셋째 줄로 올리고 등수는 그대로 둔다', () => {
    expect(partiesOf(own('f'))).toEqual(['b', 'c', 'f', 'd', 'e']);
    expect(runnerRows(firms, own('f'))[2]).toMatchObject({ rank: 6, mine: true });
  });

  test('이미 보이거나 낙찰이 없는 사업장이면 횟수 차례 그대로다', () => {
    expect(partiesOf(own('c'))).toEqual(['b', 'c', 'd', 'e', 'f']);
    expect(partiesOf(own('a'))).toEqual(['b', 'c', 'd', 'e', 'f']);
    expect(partiesOf(own('z'))).toEqual(['b', 'c', 'd', 'e', 'f']);
  });
});
