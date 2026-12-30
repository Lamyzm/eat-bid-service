import type { MyResultPeriodsV1Response, RegisteredBusiness } from '@eatbid/contracts/api/v1/me';
import { describe, expect, test } from 'bun:test';

import { businessRows } from './business-rows';

const business = (
  businessId: string,
  supplierLabel: string | null,
  kind: RegisteredBusiness['supplier']['kind'] = 'linked'
) =>
  ({
    businessId,
    businessNumber: `900000000${businessId}`,
    supplierLabel,
    supplier: kind === 'linked' ? { kind, supplierPartyId: `7${businessId}` } : { kind }
  }) as RegisteredBusiness;

const periods = (rows: readonly (readonly [string, boolean, number, number])[]) =>
  ({
    businesses: rows.map(([businessId, linked, entered, won]) => ({
      businessId,
      linked,
      total: { figures: { entered, won } }
    }))
  }) as unknown as MyResultPeriodsV1Response;

describe('사업장 줄', () => {
  test('넣은 공고가 많은 순으로 서고, 성적을 모르는 사업장은 0건이 아니라 모름으로 맨 뒤에 선다', () => {
    const rows = businessRows({
      businesses: [
        business('1', null, 'unobserved'),
        business('2', '주식회사 가나푸드'),
        business('3', '솔향유통')
      ],
      periods: periods([
        ['1', false, 0, 0],
        ['2', true, 3, 1],
        ['3', true, 12, 0]
      ]),
      connections: new Map([['3', '12-15']])
    });
    expect(rows.map(({ name, figures, connection }) => [name, figures, connection])).toEqual([
      ['솔향유통', { entered: 12, won: 0 }, '연결됨 12-15'],
      ['가나푸드', { entered: 3, won: 1 }, '연결 전'],
      ['1번 사업장', null, '연결 전']
    ]);
  });

  test('성적과 연결을 못 읽어도 사업장은 등록 차례대로 보인다', () => {
    const rows = businessRows({
      businesses: [business('1', null), business('2', '가나푸드')],
      periods: null,
      connections: null
    });
    expect(rows.map(({ name, figures, connection }) => [name, figures, connection])).toEqual([
      ['1번 사업장', null, '–'],
      ['가나푸드', null, '–']
    ]);
  });

  test('eaT 명단에서 찾지 못한 사업장은 까닭을 말하고 업체 상세로 잇지 않는다', () => {
    const [row] = businessRows({
      businesses: [business('1', null, 'unobserved')],
      periods: null,
      connections: null
    });
    expect(row).toMatchObject({ status: '확인 중', supplierPartyId: null });
  });
});
