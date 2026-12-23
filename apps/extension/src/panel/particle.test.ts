import { describe, expect, test } from 'bun:test';

import { toParticle } from './particle';

describe('사업장 이름 뒤 조사', () => {
  test('받침이 있으면 으로, 없거나 ㄹ 받침이면 로, 한글이 아니면 (으)로다', () => {
    expect(toParticle('해들푸드')).toBe('로');
    expect(toParticle('도란축산')).toBe('으로');
    expect(toParticle('한결')).toBe('로');
    expect(toParticle('(주)ABC')).toBe('(으)로');
  });
});
