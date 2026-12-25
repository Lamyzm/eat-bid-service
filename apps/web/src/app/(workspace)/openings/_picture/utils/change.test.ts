import { describe, expect, test } from 'bun:test';

import { changeKind, fannedOut, progressOf } from './change';

describe('하루 그림이 바뀌는 방법', () => {
  test('처음에는 나타나고, 그 뒤에는 옮겨 가며, 900건을 넘는 날은 겹쳐 바뀐다', () => {
    expect(changeKind(0, 74)).toBe('appear');
    expect(changeKind(74, 60)).toBe('move');
    expect(changeKind(74, 2473)).toBe('fade');
    expect(changeKind(2473, 74)).toBe('fade');
  });

  test('처음 나타날 때는 왼쪽 줄이 먼저 나온다', () => {
    const { appearance, done } = progressOf('appear', 520, 100);
    expect(appearance(0)).toBeGreaterThan(appearance(30));
    expect(appearance(99)).toBe(0);
    expect(done).toBe(false);
    const last = progressOf('appear', 1870, 100);
    expect(last.appearance(99)).toBe(1);
    expect(last.done).toBe(true);
  });

  test('옮겨 가는 줄은 앞자리에서 떠나 새 자리에서 멈춘다', () => {
    expect(progressOf('move', 0, 10).position).toBe(0);
    expect(progressOf('move', 950, 10)).toMatchObject({ position: 1, text: 1, done: true });
  });

  test('명단이 늦게 오면 모여 있던 점이 옆으로 펴진 뒤 멈춘다', () => {
    expect(fannedOut(0)).toBe(0);
    expect(fannedOut(200)).toBeGreaterThan(0.5);
    expect(fannedOut(500)).toBe(1);
  });
});
