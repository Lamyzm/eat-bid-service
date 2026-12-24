import { describe, expect, test } from 'bun:test';

import type { MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

import { presentResultsBusinesses, shortFirmName } from './present-results-businesses';

const listed = {
  businesses: [
    {
      businessId: '7',
      supplierLabel: '여우비축산',
      supplier: { kind: 'linked', supplierPartyId: '1' }
    },
    { businessId: '8', supplierLabel: null, supplier: { kind: 'unobserved' } },
    { businessId: '9', supplierLabel: null, supplier: { kind: 'linked', supplierPartyId: '2' } }
  ]
} as unknown as MyBusinessesV1Response;

describe('결과 사업장 차례', () => {
  test('원본 업체로 이어진 사업장만 남기고 이름이 없으면 등록 순번으로 부른다', () => {
    expect(presentResultsBusinesses(listed, [])).toEqual([
      { id: '7', name: '여우비축산' },
      { id: '9', name: '3번 사업장' }
    ]);
  });

  test('목록을 못 읽었으면 장부가 다룬 사업장 차례로 센다', () => {
    expect(presentResultsBusinesses(null, ['7', '9'])).toEqual([
      { id: '7', name: '1번 사업장' },
      { id: '9', name: '2번 사업장' }
    ]);
  });

  test('좁은 칸 이름은 법인 꼴 앞머리를 떼고, 다 떼면 비는 이름은 그대로 둔다', () => {
    expect(shortFirmName('농업회사법인 주식회사 한빛정육')).toBe('한빛정육');
    expect(shortFirmName('(주)가온축산')).toBe('가온축산');
    expect(shortFirmName('나래푸드')).toBe('나래푸드');
    expect(shortFirmName('주식회사')).toBe('주식회사');
  });
});
