import { describe, expect, test } from 'bun:test';

import { customerRow, listBusiness } from '@/app/(admin)/admin/customers/__fixtures__/customers';

import { accountHint, addedText, customerHint } from './present-seat';

const HONG = { kind: 'operator', text: '홍길동' } as const;
const customer = (...labels: readonly string[]) =>
  customerRow({
    name: HONG,
    businessCount: labels.length,
    businesses: labels.map((label) => listBusiness({ label }))
  });

describe('찾은 고객 옆의 글', () => {
  test('업체명으로 찾았으면 맞은 업체를 앞에 적는다', () => {
    expect(customerHint(customer('가나푸드', '해들푸드'), '해들')).toBe('해들푸드 외 1곳');
    expect(customerHint(customer('가나푸드', '해들푸드'), '홍길동')).toBe('가나푸드 외 1곳');
    expect(customerHint(customer('가나푸드'), '')).toBe('가나푸드');
    expect(customerHint(customer(), '')).toBe('사업장 없음');
  });

  test('이름이 이미 상호면 사업장 수만 적는다', () => {
    const row = customerRow({
      name: { kind: 'business', label: '가나푸드', otherBusinessCount: 1 },
      businessCount: 2,
      businesses: [listBusiness({ label: '가나푸드' }), listBusiness({ label: '해들푸드' })]
    });
    expect(customerHint(row, '')).toBe('사업장 2곳');
  });
});

describe('들어 있는 고객 옆의 글', () => {
  test('이름이 없는 고객은 번호로, 상호로 부르는 고객은 사업장 수로 가려낸다', () => {
    expect(accountHint(HONG, '12')).toBeNull();
    expect(accountHint({ kind: 'unnamed' }, '12')).toBe('고객 12');
    expect(accountHint({ kind: 'business', label: '가나푸드', otherBusinessCount: 2 }, '12')).toBe(
      '사업장 3곳'
    );
    expect(
      accountHint({ kind: 'business', label: '가나푸드', otherBusinessCount: 0 }, '12')
    ).toBeNull();
  });

  test('넣은 날은 한국 날짜이고 해가 다르면 해까지 적는다', () => {
    expect(addedText('2027-01-01T16:00:00Z', '2027-01-03T03:00:00Z')).toBe('01-02 넣음');
    expect(addedText('2026-12-31T01:00:00Z', '2027-01-03T03:00:00Z')).toBe('2026-12-31 넣음');
  });
});
