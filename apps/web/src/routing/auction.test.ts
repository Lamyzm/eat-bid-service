import { describe, expect, test } from 'bun:test';

import { buildAuctionRoute } from './auction';

describe('공고 상세 주소 만들기', () => {
  test('주소는 숫자 공고 ID이고 기본 지역이면 지역을 붙이지 않는다', () => {
    expect(buildAuctionRoute({ auctionId: '9007199254740993' })).toBe('/auctions/9007199254740993');
    expect(buildAuctionRoute({ auctionId: '7', area: null })).toBe('/auctions/7');
    expect(buildAuctionRoute({ auctionId: '7', area: '31' })).toBe('/auctions/7?area=31');
  });

  test('앞 화면에서 고른 사업장을 싣고, 사업장 전체면 싣지 않는다', () => {
    expect(buildAuctionRoute({ auctionId: '7', businessIds: [] })).toBe('/auctions/7');
    const route = buildAuctionRoute({ auctionId: '7', businessIds: ['12', '3'] });
    expect(new URL(route, 'http://localhost').searchParams.get('biz')).toBe('12,3');
  });
});
