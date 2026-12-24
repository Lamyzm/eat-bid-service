/** @module 책임: 달마다 보기에서 고른 달과 짚은 달을 든다. 달은 열쇠로 기억해 조건을 바꿔 달 수가 달라져도 같은 달을 가리키고, 없으면 가장 최근 달이다. */
'use client';

import { useState } from 'react';

import type { MarketMonth } from '../utils/months';

export interface MonthPick {
  readonly active: number;
  readonly hover: (index: number | null) => void;
  readonly pick: (index: number) => void;
}

export function useMonthPick(months: readonly MarketMonth[]): MonthPick {
  const [picked, setPicked] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const find = (key: string | null) => months.findIndex((month) => month.key === key);
  const kept = find(picked) === -1 ? months.length - 1 : find(picked);
  return {
    active: find(hovered) === -1 ? kept : find(hovered),
    hover: (index) => setHovered(index === null ? null : (months[index]?.key ?? null)),
    pick: (index) => setPicked(months[index]?.key ?? null)
  };
}
