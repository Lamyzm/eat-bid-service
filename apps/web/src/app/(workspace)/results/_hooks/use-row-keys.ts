/** @module 책임: 줄을 고르는 표에서 위아래 화살표와 Home·End로 고른 줄과 초점을 함께 옮긴다. 줄의 고르기 단추(`data-row-pick`)는 화면에 선 차례대로다. */
'use client';

import { useCallback, type KeyboardEvent } from 'react';

function nextIndex(key: string, from: number, count: number): number | null {
  switch (key) {
    case 'ArrowDown':
      return Math.min(count - 1, from + 1);
    case 'ArrowUp':
      return Math.max(0, from - 1);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

/** 표의 몸(`tbody`)에 건다. */
export function useRowKeys(pick: (key: string) => void) {
  return useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-row-pick]')];
      // 초점이 같은 줄의 학교 이름 링크에 있어도 그 줄에서부터 옮긴다.
      const line = document.activeElement?.closest('tr');
      const from = rows.findIndex((row) => line?.contains(row) === true);
      const to = from === -1 ? null : nextIndex(event.key, from, rows.length);
      const target = to === null ? undefined : rows[to];
      const key = target?.dataset.rowPick;
      if (target === undefined || key === undefined) return;
      event.preventDefault();
      target.focus();
      if (to !== from) pick(key);
    },
    [pick]
  );
}
