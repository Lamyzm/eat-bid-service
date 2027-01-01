import { describe, expect, it } from 'bun:test';

import { readingStep } from './reading-step';

describe('지금 읽는 사진 번호', () => {
  it('나란히 선 두 장이 함께 걸치면 앞 번호 하나만 켠다', () => {
    expect(readingStep({ onLine: [4, 3], picked: null, before: 1 })).toBe(3);
  });

  it('누른 번호가 걸쳐 있는 동안은 옆 사진보다 먼저다', () => {
    expect(readingStep({ onLine: [3, 4], picked: 4, before: 1 })).toBe(4);
    expect(readingStep({ onLine: [5, 6], picked: 4, before: 4 })).toBe(5);
  });

  it('사진 사이의 빈 곳을 지날 때는 번호를 그대로 둔다', () => {
    expect(readingStep({ onLine: [], picked: null, before: 7 })).toBe(7);
  });
});
