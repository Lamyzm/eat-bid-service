import { describe, expect, test } from 'bun:test';

import { pinOnChange } from './bead-pin';

describe('시각 줄의 고정', () => {
  test('가리켜 뜬 목록은 손이 떠나면 닫히고, 누르면 닫히지 않고 고정된다', () => {
    const hovered = { pinned: null, hour: 13 };
    expect(pinOnChange({ ...hovered, isOpening: true, reason: 'trigger-hover' })).toEqual({
      pinned: null,
      isStopped: false
    });
    expect(pinOnChange({ ...hovered, isOpening: false, reason: 'trigger-hover' })).toEqual({
      pinned: null,
      isStopped: false
    });
    expect(pinOnChange({ ...hovered, isOpening: false, reason: 'trigger-press' })).toEqual({
      pinned: 13,
      isStopped: true
    });
  });

  test('닫힌 시각을 누르거나 뜨자마자 누르면 열린 채 고정된다', () => {
    expect(
      pinOnChange({ pinned: null, hour: 13, isOpening: true, reason: 'trigger-press' })
    ).toEqual({ pinned: 13, isStopped: false });
  });

  test('고정한 목록은 손이 떠나도 남고, 그동안 다른 시각은 가리켜도 뜨지 않는다', () => {
    expect(
      pinOnChange({ pinned: 13, hour: 13, isOpening: false, reason: 'trigger-hover' })
    ).toEqual({ pinned: 13, isStopped: true });
    expect(pinOnChange({ pinned: 13, hour: 14, isOpening: true, reason: 'trigger-hover' })).toEqual(
      { pinned: 13, isStopped: true }
    );
  });

  test('고정한 목록은 다시 누르기, Esc, 바깥 누르기, 초점이 나감으로 닫힌다', () => {
    for (const reason of ['trigger-press', 'escape-key', 'outside-press', 'focus-out'])
      expect(pinOnChange({ pinned: 13, hour: 13, isOpening: false, reason })).toEqual({
        pinned: null,
        isStopped: false
      });
  });

  test('다른 시각을 누르면 고정이 그 시각으로 옮고, 앞 목록이 뒤늦게 닫혀도 풀리지 않는다', () => {
    expect(pinOnChange({ pinned: 13, hour: 14, isOpening: true, reason: 'trigger-press' })).toEqual(
      { pinned: 14, isStopped: false }
    );
    expect(
      pinOnChange({ pinned: 14, hour: 13, isOpening: false, reason: 'outside-press' })
    ).toEqual({ pinned: 14, isStopped: false });
  });
});
