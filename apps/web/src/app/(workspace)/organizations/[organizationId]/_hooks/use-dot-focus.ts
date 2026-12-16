/**
 * @module 책임: 점 그림 하나의 짚은 점(포인터에서 가장 가까운 점 또는 방향키로 옮긴 점)을 쥐고, 포인터·키 사건을 그 점으로 바꾼다. 팁은
 * 마우스만 닿으면 키보드 사용자가 숫자를 못 읽으므로 같은 점을 방향키로도 짚게 한다. 학교 상세의 두 그림(지난 공고·산점도)이 쓴다.
 * 공고 상세(`auctions/[auctionId]/_past/hooks/use-dot-focus.ts`)와 같은 꼴이며, 세 화면째가 쓰면 `shared/ui/plot`으로 올린다. 짚은 점을 그림
 * 밖(그림 위 범례)도 읽어야 하면 부르는 쪽이 상태를 쥐고 넘긴다.
 */
'use client';

import { type KeyboardEvent, type PointerEvent, useState } from 'react';

import { nearestPoint, type PlotPoint } from '@/shared/ui/plot/nearest-point';

const HOVER_RADIUS = 24;

export function useDotFocus<T extends PlotPoint>(
  points: readonly T[],
  order: readonly T[],
  /** 바깥이 쥔 짚은 점 id와 바꾸개다. 없으면 이 hook이 쥔다. */
  held?: readonly [string | null, (id: string | null) => void]
) {
  const own = useState<string | null>(null);
  const [activeId, setActiveId] = held ?? own;
  const active = points.find((point) => point.id === activeId) ?? null;
  const step = (delta: number) => {
    if (order.length === 0) return;
    const index = order.findIndex((point) => point.id === activeId);
    const next =
      index === -1
        ? delta > 0
          ? 0
          : order.length - 1
        : Math.min(order.length - 1, Math.max(0, index + delta));
    setActiveId(order[next]?.id ?? null);
  };
  return {
    active,
    onPointerMove: (event: PointerEvent<Element>) => {
      const box = event.currentTarget.getBoundingClientRect();
      const near = nearestPoint(
        points,
        event.clientX - box.left,
        event.clientY - box.top,
        HOVER_RADIUS
      );
      setActiveId(near?.id ?? null);
    },
    onPointerLeave: () => setActiveId(null),
    onKeyDown: (event: KeyboardEvent<Element>) => {
      // 조합 키(Shift+←/→ 옮기기, Ctrl 확대 등)는 그림을 품은 판·브라우저의 몫이다.
      if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') step(1);
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') step(-1);
      else if (event.key === 'Home') setActiveId(order[0]?.id ?? null);
      else if (event.key === 'End') setActiveId(order.at(-1)?.id ?? null);
      // 짚은 것이 없으면 Esc를 삼키지 않는다 — 그림을 품은 판이 Esc로 닫히게 둔다.
      else if (event.key === 'Escape' && activeId !== null) setActiveId(null);
      else return;
      event.preventDefault();
    },
    onBlur: () => setActiveId(null)
  };
}
