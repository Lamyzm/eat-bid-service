/**
 * @module 책임: 다시 보는 동안 창 전체에서 Space는 재생과 멈춤, 좌우 화살표는 앞뒤 공고, Esc는 닫기로 듣는다. 떠 있는 창이나 입력이 쓰는 글쇠는 가로채지
 * 않는다(PDR-0040 `배치와 움직임`).
 */
'use client';

import { useEffect, useEffectEvent } from 'react';

export interface ReplayKeys {
  readonly onToggle: () => void;
  readonly onPrevious: () => void;
  readonly onNext: () => void;
  readonly onClose: () => void;
}

/** 스스로 글쇠를 쓰는 자리다. 단추는 Space만 쓴다. */
const TYPES =
  'input, textarea, select, [contenteditable], [role=combobox], [data-base-ui-portal] *';
const PRESSES = 'a, button';

export function useReplayKeys(active: boolean, keys: ReplayKeys): void {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const target = event.target instanceof Element ? event.target : null;
    // 떠 있는 창은 Esc를 받아 더 올라가지 않게 막는다. 여기까지 온 Esc는 다시 보기의 것이다.
    if (event.key !== 'Escape' && target?.closest(TYPES) != null) return;
    switch (event.key) {
      case 'Escape':
        keys.onClose();
        return;
      case 'ArrowLeft':
        keys.onPrevious();
        break;
      case 'ArrowRight':
        keys.onNext();
        break;
      case ' ':
        if (target?.closest(PRESSES) != null) return;
        // 누르고 있으면 재생과 멈춤이 되풀이된다.
        if (!event.repeat) keys.onToggle();
        break;
      default:
        return;
    }
    event.preventDefault();
  });
  useEffect(() => {
    if (!active) return;
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [active]);
}
