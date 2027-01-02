/**
 * @module 책임: 저장하거나 펼치면 누른 단추가 사라지고 다른 것이 서는 판에서, 누른 사람의 초점을 새로 선 것으로 옮긴다(#1689). 다른 운영자가 바꿔 판이 달라졌을
 * 때는 옮기지 않는다.
 */
'use client';

import { useCallback, useEffect, useRef } from 'react';

/** @param showing 판이 지금 보이는 갈래의 이름이다. 이 이름이 바뀔 때 초점을 옮긴다. */
export function useReplacementFocus(showing: string) {
  const pressedOn = useRef<string>(null);
  const standing = useRef<HTMLElement>(null);
  const replacement = useCallback((node: HTMLElement | null) => {
    standing.current = node;
  }, []);
  // ref가 붙는 때에 옮기면 저장 중에 다시 그릴 때 아직 사라지지 않은 단추로 간다. 갈래가 바뀐 뒤에 옮긴다.
  useEffect(() => {
    if (pressedOn.current === null || pressedOn.current === showing) return;
    pressedOn.current = null;
    standing.current?.focus();
  }, [showing]);
  return {
    /** 새로 설 것에 다는 ref다. */
    replacement,
    /** 판이 바뀔 단추를 눌렀다. */
    expectChange: () => {
      pressedOn.current = showing;
    },
    /** 저장하지 못해 판이 그대로다. */
    forgetChange: () => {
      pressedOn.current = null;
    }
  };
}
