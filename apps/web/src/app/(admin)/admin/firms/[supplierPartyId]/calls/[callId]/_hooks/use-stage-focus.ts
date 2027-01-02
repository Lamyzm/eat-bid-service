/**
 * @module 책임: 통화 화면에 들어오거나 왼쪽 칸이 바뀌어 누르던 단추가 사라지면, 초점을 업체 이름이나 새 칸의 제목으로 옮긴다(#1693).
 */
'use client';

import { useEffect, useRef, type RefObject } from 'react';

interface StageFocusOptions {
  readonly titleId: string;
  readonly panel: RefObject<HTMLElement | null>;
  /** 왼쪽 칸에 무엇이 보이는지다. */
  readonly stage: string;
}

export function useStageFocus({ titleId, panel, stage }: StageFocusOptions): void {
  const before = useRef<string | null>(null);
  useEffect(() => {
    const entered = before.current === null;
    before.current = stage;
    // 누르던 단추가 남아 있으면 그대로 둔다.
    if (document.activeElement !== document.body) return;
    const title = entered
      ? document.getElementById(titleId)
      : panel.current?.querySelector<HTMLElement>('h2');
    title?.focus({ preventScroll: true });
  }, [stage, titleId, panel]);
}
