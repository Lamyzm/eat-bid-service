import { describe, expect, test } from 'bun:test';

import {
  businessNumberError,
  businessNumberFromHash,
  businessNumberOf,
  typedBusinessNumber
} from './business-register';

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

describe('사업자등록번호 칸', () => {
  test('적는 동안 숫자만 남겨 세 토막으로 끊고 열 자리를 넘기지 않는다', () => {
    expect(
      ['123', '1234', '123456', '12345678901234', '123-45-67890', '12a3'].map(typedBusinessNumber)
    ).toEqual(['123', '123-4', '123-45-6', '123-45-67890', '123-45-67890', '123']);
  });

  test('끊는 줄표만 남기고 지워도 줄표가 되살아나지 않는다', () => {
    expect(typedBusinessNumber('123-')).toBe('123');
  });

  test('모자라면 다 적어 달라고 하고, 한 자리가 틀리면 다시 확인하라고 하고, 맞으면 숫자 열 자리로 보낸다', () => {
    expect(businessNumberError('')).toBe('숫자 10자리를 모두 적어 주세요');
    expect(businessNumberError('123-45-678')).toBe('숫자 10자리를 모두 적어 주세요');
    expect(businessNumberError('900-00-00036')).toBe('사업자등록번호를 다시 확인해 주세요');
    expect(businessNumberError('900-00-00035')).toBeUndefined();
    expect(businessNumberOf('900-00-00035')).toBe('9000000035');
  });
});
