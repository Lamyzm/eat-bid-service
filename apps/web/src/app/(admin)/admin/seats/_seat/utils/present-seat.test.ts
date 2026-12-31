import { describe, expect, test } from 'bun:test';

import { customerRow, listBusiness } from '@/app/(admin)/admin/customers/__fixtures__/customers';

import { accountHint, addedText, customerHint, customerNo } from './present-seat';

const HONG = { kind: 'operator', text: '홍길동' } as const;
const customer = (...labels: readonly string[]) =>
  customerRow({
    name: HONG,
    businessCount: labels.length,
    businesses: labels.map((label) => listBusiness({ label }))
  });

describe('찾은 고객 옆의 글', () => {
  test('업체명으로 찾았으면 맞은 업체를 앞에 적는다', () => {
    expect(customerHint(customer('예시푸드', '보기유통'), '보기')).toBe('보기유통 외 1곳');
    expect(customerHint(customer('예시푸드', '보기유통'), '홍길동')).toBe('예시푸드 외 1곳');
    expect(customerHint(customer('예시푸드'), '')).toBe('예시푸드');
    expect(customerHint(customer(), '')).toBe('사업장 없음');
  });

  test('이름이 이미 상호면 사업장 수만 적는다', () => {
    const row = customerRow({
      name: { kind: 'business', label: '예시푸드', otherBusinessCount: 1 },
      businessCount: 2,
      businesses: [listBusiness({ label: '예시푸드' }), listBusiness({ label: '보기유통' })]
    });
    expect(customerHint(row, '')).toBe('사업장 2곳');
  });
});

describe('들어 있는 고객 옆의 글', () => {
  test('고객마다 번호를 적고, 상호로 부르는 고객은 사업장이 더 있으면 수를 적는다', () => {
    const firm = { kind: 'business', label: '예시푸드' } as const;
    expect(customerNo('12')).toBe('고객 12');
    expect(accountHint(HONG)).toBeNull();
    expect(accountHint({ kind: 'unnamed' })).toBeNull();
    expect(accountHint({ ...firm, otherBusinessCount: 2 })).toBe('사업장 3곳');
    expect(accountHint({ ...firm, otherBusinessCount: 0 })).toBeNull();
  });

  test('넣은 날은 한국 날짜이고 해가 다르면 해까지 적는다', () => {
    expect(addedText('2027-01-01T16:00:00Z', '2027-01-03T03:00:00Z')).toBe('01-02 넣음');
    expect(addedText('2026-12-31T01:00:00Z', '2027-01-03T03:00:00Z')).toBe('2026-12-31 넣음');
  });
});
