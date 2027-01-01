import { describe, expect, it } from 'bun:test';

import { readingStep, stepOfHash } from './reading-step';

describe('주소가 가리키는 번호', () => {
  it('있는 번호만 읽고 나머지 자리와 없는 번호는 지나친다', () => {
    expect(
      ['#5', '#13', '#14', '#0', '#05', '#know', ''].map((hash) => stepOfHash(hash, 13))
    ).toEqual([5, 13, null, null, null, null, null]);
  });
});

describe('지금 읽는 사진 번호', () => {
  it('나란히 선 두 장이 함께 걸치면 앞 번호 하나만 켠다', () => {
    expect(readingStep({ onLine: [4, 3], picked: null, before: 1, end: null })).toBe(3);
  });

  it('누른 번호가 걸쳐 있는 동안은 옆 사진보다 먼저다', () => {
    expect(readingStep({ onLine: [3, 4], picked: 4, before: 1, end: null })).toBe(4);
    expect(readingStep({ onLine: [5, 6], picked: 4, before: 4, end: null })).toBe(5);
  });

  it('사진 사이의 빈 곳을 지날 때는 번호를 그대로 둔다', () => {
    expect(readingStep({ onLine: [], picked: null, before: 7, end: null })).toBe(7);
  });

  it('맨 아래로 한 번에 내려가 설명서 끝 칸을 읽을 때는 마지막 번호다', () => {
    expect(readingStep({ onLine: [], picked: 4, before: 1, end: 13 })).toBe(13);
    expect(readingStep({ onLine: [12], picked: null, before: 1, end: 13 })).toBe(12);
  });
});
