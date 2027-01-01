import { describe, expect, test } from 'bun:test';

import {
  customerNo,
  seatAreaParts,
  seatAreaText,
  seatCustomerName,
  seatCustomerNoun
} from './seat-names';

const area = (label: string | null) => ({ code: '15653', label });

describe('자리 지역의 이름', () => {
  test('시도와 지역을 나누고 원본의 빈칸을 걷는다', () => {
    expect(seatAreaParts(area('경남/김해시'))).toEqual({ sido: '경남', name: '김해시' });
    expect(seatAreaParts(area('서울 / 전체'))).toEqual({ sido: '서울', name: '전체' });
    expect(seatAreaText(area('부산/전체'))).toBe('부산 전체');
  });

  test('이름을 아직 못 본 코드는 코드 글자로 부른다', () => {
    expect(seatAreaParts(area(null))).toEqual({ sido: null, name: '15653' });
    expect(seatAreaText(area(null))).toBe('15653');
  });
});

describe('자리에 든 고객의 이름', () => {
  test('상호로 부르는 고객에게 다른 사업장 수를 붙이지 않는다', () => {
    const name = { kind: 'business', label: '예시푸드', otherBusinessCount: 2 } as const;
    expect(seatCustomerName(name)).toBe('예시푸드');
    expect(seatCustomerNoun(name)).toBe('예시푸드 고객');
  });

  test('이름이 없는 고객은 문장에서 이름 없는 고객이라고 부른다', () => {
    expect(seatCustomerName({ kind: 'unnamed' })).toBe('이름 없음');
    expect(seatCustomerNoun({ kind: 'unnamed' })).toBe('이름 없는 고객');
    expect(customerNo('12')).toBe('고객 12');
  });
});
