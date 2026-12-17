import { describe, expect, test } from 'bun:test';

import { businessNumberFromHash } from './business-register';

describe('확장이 주소 조각에 실어 보낸 사업자번호', () => {
  test('확장 패널의 사업장 등록 주소에서 번호를 꺼낸다', () => {
    expect(businessNumberFromHash('#business-number=123-45-67890')).toBe('123-45-67890');
    expect(businessNumberFromHash('#business-number=1234567890')).toBe('1234567890');
  });

  test('번호가 없거나 비었으면 칸을 채우지 않는다', () => {
    expect(businessNumberFromHash('')).toBeNull();
    expect(businessNumberFromHash('#')).toBeNull();
    expect(businessNumberFromHash('#business-number=')).toBeNull();
    expect(businessNumberFromHash('#other=1')).toBeNull();
  });
});
