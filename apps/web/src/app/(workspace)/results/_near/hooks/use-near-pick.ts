/**
 * @module 책임: 점 그림에서 고른 공고를 기억한다. 누르거나 자판으로 고르면 그대로 남고, 마우스로 짚는 동안에는 짚은 공고를 먼저 보인다. 그림을 벗어나면 고른
 * 공고로 돌아온다 — 카드로 마우스를 옮기는 길에 다른 공고로 바뀌지 않는다.
 */
'use client';

import { useState } from 'react';

import type { FullRow } from '../utils/full-plot';

export interface NearPick {
  /** 지금 보이는 공고의 차례다. 공고가 없으면 -1이다. */
  readonly index: number;
  readonly pick: (index: number) => void;
  readonly hover: (index: number | null) => void;
}

/** @param closestId 처음 고를 공고다. 그림에 없으면 첫 공고를 고른다. */
export function useNearPick(rows: readonly FullRow[], closestId: string | null): NearPick {
  const [pinned, setPinned] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const idAt = (index: number) =>
    rows[Math.max(0, Math.min(rows.length - 1, index))]?.auctionId ?? null;
  const indexOf = (id: string | null) =>
    id === null ? -1 : rows.findIndex(({ auctionId }) => auctionId === id);
  const found = [hovered, pinned, closestId].map(indexOf).find((index) => index >= 0);
  return {
    index: found ?? (rows.length === 0 ? -1 : 0),
    pick(index) {
      setPinned(idAt(index));
      setHovered(null);
    },
    hover: (index) => setHovered(index === null ? null : idAt(index))
  };
}
