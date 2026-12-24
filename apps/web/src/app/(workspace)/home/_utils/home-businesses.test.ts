import { describe, expect, test } from 'bun:test';

import { businessNamesOf } from './home-businesses';

describe('홈의 사업장 이름', () => {
  test('목록에 없는 사업장은 이름을 지어내지 않고 사업장이라고 한다', () => {
    const nameOf = businessNamesOf([
      { businessId: '1', name: '주식회사 가나푸드', shortName: '가나푸드', supplierPartyId: '7001' }
    ]);
    expect(nameOf('1')).toBe('가나푸드');
    expect(nameOf('9')).toBe('사업장');
  });
});
