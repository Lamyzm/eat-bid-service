import { describe, expect, test } from 'bun:test';

import { mapAccountResourceError } from '@/api/account/account-resource-error';

import { businessNumberFromHash, registerFailureText } from './business-register';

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

describe('등록 실패 글', () => {
  const list = [{ businessNumber: '9000000035' }];

  test('서버가 거절하면 다시 읽은 목록에 그 번호가 있는지로 중복과 상한을 가른다', () => {
    const conflict = mapAccountResourceError({ isProblem: () => true } as never, { status: 409 });
    expect(registerFailureText(conflict, '9000000035', list)).toBe('이미 등록된 사업장이에요.');
    expect(registerFailureText(conflict, '9000000026', list)).toMatch(
      /^사업장은 최대 \d+곳까지 등록할 수 있어요\.$/
    );
    expect(registerFailureText(conflict, '9000000026', null)).toContain('이미 등록된 사업장이거나');
  });

  test('그 밖의 실패는 다시 시도하라고 한다', () => {
    expect(registerFailureText(new Error('끊김'), '9000000035', list)).toBe(
      '등록하지 못했어요. 다시 시도해 주세요.'
    );
  });
});
