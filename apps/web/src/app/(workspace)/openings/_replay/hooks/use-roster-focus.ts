/**
 * @module 책임: 명단을 Tab 한 자리로 묶고 안에서는 위아래 화살표로 업체를 옮기게 한다. 업체가 수십 곳이어도 Tab 한 번이면 재생 단추로 간다. 낙찰이 나와 명단을 새로
 * 세우면 초점이 있던 업체로 돌려놓는다.
 */
'use client';

import { useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';

import type { RosterLine } from '../utils/roster-list';

export function useRosterFocus(lines: readonly RosterLine[], kind: string) {
  const ref = useRef<HTMLDivElement>(null);
  const isInside = useRef(false);
  const [lastId, setLastId] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (!isInside.current || document.activeElement !== document.body) return;
    rowsIn(ref.current)
      .find(({ dataset }) => dataset.bid === lastId)
      ?.focus();
    // 명단을 새로 세울 때만 돌려놓는다.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  return {
    ref,
    stopId: stopOf(lines, lastId),
    onFocus: ({ target }: FocusEvent<HTMLElement>) => {
      isInside.current = true;
      setLastId(target.dataset.bid ?? null);
    },
    onBlur: () => {
      isInside.current = false;
    },
    onKeyDown: (event: KeyboardEvent) => {
      const rows = rowsIn(ref.current);
      const at = rows.findIndex((row) => row === document.activeElement);
      const next = rows[nextOf(event.key, at, rows.length)];
      if (next === undefined) return;
      event.preventDefault();
      next.focus();
    }
  };
}

const rowsIn = (box: HTMLElement | null): readonly HTMLElement[] =>
  box === null ? [] : [...box.querySelectorAll<HTMLElement>('[data-bid]')];

function nextOf(key: string, at: number, count: number): number {
  switch (key) {
    case 'ArrowDown':
      return Math.min(at + 1, count - 1);
    case 'ArrowUp':
      return Math.max(at - 1, 0);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return -1;
  }
}

/** Tab으로 들어갈 때 설 업체다. 마지막에 있던 곳, 없으면 낙찰 업체다. 낙찰이 나오기 전에는 맨 위 업체라 누가 낙찰인지 드러나지 않는다. */
function stopOf(lines: readonly RosterLine[], lastId: string | null): string | null {
  const bids = lines.flatMap((line) => (line.kind === 'bid' ? [line.bid] : []));
  if (bids.some(({ id }) => id === lastId)) return lastId;
  const ranked = lines.some(({ kind }) => kind === 'floor');
  return ((ranked ? bids.find(({ awarded }) => awarded) : undefined) ?? bids[0])?.id ?? null;
}
