import { expect, test } from 'bun:test';

import { fullRanks } from './present-full-ranking';

const business = (businessId: string, supplierPartyId: string | null) => ({
  businessId,
  name: `가나푸드 ${businessId}`,
  shortName: `가나푸드 ${businessId}`,
  supplierPartyId
});

test('순위 밖의 내 사업장을 순위 차례로 붙이고, 위에 이미 있거나 업체를 찾지 못한 사업장은 뺀다', () => {
  const rows = fullRanks(
    {
      top: [
        { rank: 1, supplierPartyId: '10', name: '다라수산', auctionCount: 8, businessId: null },
        { rank: 2, supplierPartyId: '11', name: '가나푸드 1', auctionCount: 4, businessId: '1' }
      ],
      businesses: [
        { businessId: '1', linked: true, rank: 2, auctionCount: 4 },
        { businessId: '2', linked: true, rank: 30, auctionCount: 1 },
        { businessId: '3', linked: true, rank: 20, auctionCount: 2 },
        { businessId: '4', linked: false, rank: null, auctionCount: 0 }
      ]
    },
    [business('1', '11'), business('2', '12'), business('3', '13'), business('4', null)]
  );
  expect(rows.map(({ supplierPartyId, share, mine }) => [supplierPartyId, share, mine])).toEqual([
    ['10', 1, false],
    ['11', 0.5, true],
    ['13', 0.25, true],
    ['12', 0.125, true]
  ]);
});
