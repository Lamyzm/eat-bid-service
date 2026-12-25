/**
 * @module 책임: 자판으로 공고를 연 뒤 이 화면으로 돌아오면 초점을 그림에 돌려준다. 다른 화면에 다녀오는 동안 이 화면은 숨어 있을 뿐이라, 돌아올 때 effect가 다시
 * 돈다.
 */
'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';

export function useReturnFocus(): {
  readonly field: RefObject<HTMLDivElement | null>;
  /** 자판으로 이 화면을 떠나기 직전에 부른다. */
  readonly leave: () => void;
  readonly focus: () => void;
} {
  const field = useRef<HTMLDivElement>(null);
  const left = useRef(false);
  useEffect(() => {
    if (left.current) focusIn(field.current);
    left.current = false;
  }, []);
  const leave = useCallback(() => {
    left.current = true;
  }, []);
  const focus = useCallback(() => {
    left.current = false;
    focusIn(field.current);
  }, []);
  return { field, leave, focus };
}

/** 공고를 고르는 입력이다. 공고가 하나뿐이면 여는 단추다. */
function focusIn(field: HTMLElement | null): void {
  field?.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true });
}
