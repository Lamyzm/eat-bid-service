import { describe, expect, test } from 'bun:test';

import { shownOnChange } from './shown-hour';

const pinned = { hour: 13, isPinned: true };
const hovered = { hour: 13, isPinned: false };

describe('시각 줄에서 목록이 뜬 시각', () => {
  test('가리키면 뜨고 손이 떠나면 닫힌다', () => {
    expect(shownOnChange(null, { hour: 13, isOpening: true, reason: 'trigger-hover' })).toEqual(
      hovered
    );
    expect(
      shownOnChange(hovered, { hour: 13, isOpening: false, reason: 'trigger-hover' })
    ).toBeNull();
  });

  test('누르면 닫혀 있었든 가리켜 떠 있었든 열린 채 고정된다', () => {
    for (const [shown, isOpening] of [
      [null, true],
      [hovered, true],
      [hovered, false]
    ] as const)
      expect(shownOnChange(shown, { hour: 13, isOpening, reason: 'trigger-press' })).toEqual(
        pinned
      );
  });

  test('고정한 동안에는 손이 떠나거나 다른 시각을 가리켜도 바뀌지 않는다', () => {
    expect(shownOnChange(pinned, { hour: 13, isOpening: false, reason: 'trigger-hover' })).toBe(
      pinned
    );
    expect(shownOnChange(pinned, { hour: 14, isOpening: true, reason: 'trigger-hover' })).toBe(
      pinned
    );
  });

  test('고정한 목록은 다시 누르기, Esc, 바깥 누르기, 초점이 떠남으로 닫힌다', () => {
    for (const reason of ['trigger-press', 'escape-key', 'outside-press', 'focus-out'])
      expect(shownOnChange(pinned, { hour: 13, isOpening: false, reason })).toBeNull();
  });

  test('다른 시각을 누르거나 그리로 초점이 가면 그 시각만 뜨고, 앞 목록이 뒤늦게 닫혀도 남는다', () => {
    const next = shownOnChange(pinned, { hour: 14, isOpening: true, reason: 'trigger-press' });
    expect(next).toEqual({ hour: 14, isPinned: true });
    expect(shownOnChange(next, { hour: 13, isOpening: false, reason: 'outside-press' })).toBe(next);
    expect(shownOnChange(pinned, { hour: 14, isOpening: true, reason: 'trigger-focus' })).toEqual({
      hour: 14,
      isPinned: false
    });
  });
});
