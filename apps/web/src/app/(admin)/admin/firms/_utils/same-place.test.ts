import { describe, expect, test } from 'bun:test';

import { isSamePress, pressOf } from './same-place';

const next = new EventTarget();
const other = new EventTarget();
const mouse = (clientX: number, clientY: number, target = next) =>
  pressOf({ detail: 1, clientX, clientY, target });
const keyboard = (target: EventTarget) => pressOf({ detail: 0, clientX: 0, clientY: 0, target });

describe('이어 누른 것인지 가리기', () => {
  test('마우스는 누른 자리로 가린다. 그 자리의 단추가 바뀌어도 이어 누른 것이다', () => {
    expect(isSamePress(mouse(100, 100), mouse(104, 97, other))).toBe(true);
    expect(isSamePress(mouse(100, 100), mouse(100, 160))).toBe(false);
  });

  test('키보드는 자리가 없어 초점이 있던 단추로 가린다', () => {
    expect(isSamePress(keyboard(next), keyboard(next))).toBe(true);
    expect(isSamePress(keyboard(next), keyboard(other))).toBe(false);
  });

  test('마우스로 누른 뒤 키보드로 누른 것은 이어 누른 것이 아니다', () => {
    expect(isSamePress(mouse(0, 0), keyboard(next))).toBe(false);
  });
});
