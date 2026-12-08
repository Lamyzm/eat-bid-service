import { describe, expect, test } from 'bun:test';

import { ledgerRow, ledgerValue } from '@/entities/auction-ledger/__fixtures__/ledger';

import { gatherAuctions } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-auctions';
import { presentEatbidBand } from './present-eatbid-band';

describe('학교 eatbid 값 띠', () => {
  test('사업장마다 넣은 공고 중 eatbid 값이 있던 공고를 분모로 eatbid 값 낙찰을, 넣은 공고를 분모로 내 값 낙찰을 센다', () => {
    const auctions = gatherAuctions([
      ledgerRow({ auctionId: '1' }),
      ledgerRow({
        auctionId: '2',
        own: { value: ledgerValue('89.4000'), belowFloor: false, won: true }
      }),
      ledgerRow({ auctionId: '3', eatbid: { state: 'none', reason: 'not-computed' } }),
      ledgerRow({ auctionId: '4', own: null }),
      ledgerRow({ auctionId: '5', businessId: '4', own: null })
    ]);
    expect(
      presentEatbidBand(auctions, [
        { businessId: '3', name: '오뚜기축산' },
        { businessId: '4', name: '신성유통' }
      ])
    ).toEqual([
      { name: '오뚜기축산', submitted: 3, ownWon: 1, valued: 2, eatbidWon: 2 },
      { name: '신성유통', submitted: 0, ownWon: 0, valued: 0, eatbidWon: 0 }
    ]);
  });
});
