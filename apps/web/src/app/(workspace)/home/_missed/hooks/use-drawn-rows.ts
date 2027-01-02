/** @module 책임: 읽은 줄 가운데 지금 그릴 앞부분을 고른다. 한 쪽(120줄)을 한 번에 그리면 칸을 펼치는 순간 화면이 멈춘다. */
'use client';

import { useDeferredValue } from 'react';

import { useDrawLimit } from '@/shared/ui/expand-board/use-draw-limit';

/** 판의 한 화면은 여덟 줄 남짓이다(`missed.css`의 `--compared-row`). */
const ROWS_AT_ONCE = 12;

export function useDrawnRows<Row>(rows: readonly Row[]) {
  const ready = useDeferredValue(rows);
  const { limit, end, drawMore } = useDrawLimit(ROWS_AT_ONCE);
  const isAll = limit >= ready.length;
  return { drawn: isAll ? ready : ready.slice(0, limit), isAll, end, drawMore };
}
