import { describe, expect, test } from 'bun:test';

import type { OperatorCustomerBusiness } from '@/api/operator';
import type { SharedBusinessState } from '@/app/(admin)/admin/customers/[workspaceId]/_shared-customers/utils/shared-business';

import { areaCellOf, openRowOf, sharedCellOf } from './present-rows';

const businesses = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    registeredBusinessId: String(index + 1),
    status: 'learned'
  })) as unknown as OperatorCustomerBusiness[];

describe('처음 펼친 사업장', () => {
  test('세 곳까지는 첫 사업장을 펼치고 그보다 많으면 모두 접는다', () => {
    expect(openRowOf(businesses(3), undefined, null)).toBe('1');
    expect(openRowOf(businesses(4), undefined, null)).toBeNull();
    expect(openRowOf([], undefined, null)).toBeNull();
  });

  test('할 일 링크로 열 사업장이 있으면 그 사업장을 펼친다', () => {
    expect(openRowOf(businesses(4), undefined, '2')).toBe('2');
  });

  test('누른 뒤에는 누른 대로 둔다. 접은 것도 누른 것이다', () => {
    expect(openRowOf(businesses(3), null, '2')).toBeNull();
    expect(openRowOf(businesses(3), '3', '2')).toBe('3');
  });
});

describe('넣을 지역 칸', () => {
  const area = (labels: readonly string[], source: string) =>
    areaCellOf(
      {
        kind: 'ready',
        index: new Map(),
        areas: new Map([
          [
            '1',
            {
              source,
              eligibilityAreas: labels.map((label, index) => ({
                codeValueId: String(index),
                code: label,
                label
              }))
            }
          ]
        ])
      } as unknown as Parameters<typeof areaCellOf>[0],
      '1'
    );

  test('첫 지역을 크게 쓰고 남은 곳 수는 출처 앞에 둔다', () => {
    expect(area(['경남/김해시', '경남/양산시', '부산/전체'], 'past-bids')).toMatchObject({
      text: '경남/김해시',
      note: '외 2곳 · 최근 12개월 투찰'
    });
    expect(area(['경남/김해시'], 'operator')).toMatchObject({ note: '운영자가 정함' });
  });

  test('정하지 않았으면 살펴볼 것으로 말한다', () => {
    expect(area([], 'unset')).toMatchObject({ text: '정하지 않음', note: null, caution: true });
  });
});

describe('함께 넣은 고객 칸', () => {
  const shared = (over: object) =>
    sharedCellOf({
      kind: 'ready',
      business: { basis: 'bids', counterparts: [], counterpartCount: 0, ...over }
    } as unknown as SharedBusinessState);

  test('겹친 고객이 없으면 없음, 셀 수 없으면 0곳이 아니라 빈 칸이다', () => {
    expect(shared({})).toMatchObject({ kind: 'ready', text: '없음' });
    expect(shared({ basis: null }).kind).toBe('empty');
  });

  test('읽는 중과 실패를 값과 나눈다', () => {
    expect(sharedCellOf({ kind: 'reading' } as SharedBusinessState).kind).toBe('reading');
    expect(areaCellOf({ kind: 'reading' } as Parameters<typeof areaCellOf>[0], '1').kind).toBe(
      'reading'
    );
  });
});
