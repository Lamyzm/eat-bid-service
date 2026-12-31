import { describe, expect, test } from 'bun:test';

import { toParticle } from './particle';

describe('사업장 이름 뒤 조사', () => {
  test('받침이 있으면 으로, 없거나 ㄹ 받침이면 로다', () => {
    expect(toParticle('해들푸드')).toBe('로');
    expect(toParticle('도란축산')).toBe('으로');
    expect(toParticle('한결')).toBe('로');
  });

  test('괄호 안의 마지막 글자, 숫자의 소리, 영문 글자 이름으로 고른다', () => {
    expect(toParticle('해들푸드(바다점)')).toBe('으로');
    expect(toParticle('도란축산 (주)')).toBe('로');
    expect(toParticle('푸드3')).toBe('으로');
    expect(toParticle('여우비SM')).toBe('으로');
    expect(toParticle('여우비Food')).toBe('로');
  });
});
