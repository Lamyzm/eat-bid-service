import { describe, expect, test } from 'bun:test';

import { buildFirmRoute, buildFirmSearchRoute } from './firm';

describe('업체 화면 주소', () => {
  test('업체 상세는 숫자 업체 ID로 간다', () => {
    expect(buildFirmRoute({ supplierPartyId: '3234' })).toBe('/firms/3234');
  });

  test('보는 범위는 고른 기간·묶음(낙찰 방식·하한율) 또는 모든 묶음만 주소에 싣는다', () => {
    expect(buildFirmRoute({ supplierPartyId: '7' })).toBe('/firms/7');
    expect(buildFirmRoute({ supplierPartyId: '7', period: '12m' })).toBe('/firms/7?period=12m');
    expect(
      buildFirmRoute({
        supplierPartyId: '7',
        period: '24m',
        awardMethod: '31',
        floorRate: '88.000'
      })
    ).toBe('/firms/7?period=24m&awardMethod=31&floorRate=88.000');
    expect(buildFirmRoute({ supplierPartyId: '7', bundle: 'all', awardMethod: '31' })).toBe(
      '/firms/7?bundle=all'
    );
  });

  test('업체 찾기는 앞뒤 공백을 걷은 검색어를 query로 싣고, 빈 검색어는 빈 찾기 화면이다', () => {
    expect(buildFirmSearchRoute({ q: ' 동원 축산 ' })).toBe(
      '/firms?q=%EB%8F%99%EC%9B%90+%EC%B6%95%EC%82%B0'
    );
    expect(buildFirmSearchRoute({ q: '  ' })).toBe('/firms');
    expect(buildFirmSearchRoute({ q: '푸드', cursor: '77' })).toBe(
      '/firms?q=%ED%91%B8%EB%93%9C&cursor=77'
    );
  });
});
