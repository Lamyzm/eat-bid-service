/** @module 책임: 받은 줄을 앞에서부터 나눠 붙이고, 목록 끝이 가까워지면 이어 붙인다. 한 쪽(50줄)을 한 번에 붙이면 칸을 펼치거나 다음 쪽을 읽는 순간 화면이 멈춘다. */
'use client';

import { startTransition, useState } from 'react';

import type { MoreRead } from './use-result-auctions';

/** 한 번에 붙일 줄 수다. 높은 창(1300px)의 표를 거의 채운다. */
const ROWS_AT_ONCE = 16;

/**
 * 줄을 붙일 때마다 브라우저가 칸 전체의 스타일을 다시 계산하고(`:has()` 규칙), 칸이 커지는 동안이면 두 번 한다. 그래서 펼치자마자 끝까지 붙이지 않는다. 받은
 * 줄을 다 붙인 뒤에야 다음 쪽을 읽는다. 돌려주는 값은 `MoreRows`가 그대로 받는다.
 *
 * @param atLeast 처음부터 붙일 줄 수의 아래 끝이다. 골라 온 줄이 뒤에 있으면 그 줄까지 붙인다.
 */
export function useGrowingRows<Row>(
  rows: readonly Row[],
  next: MoreRead | null = null,
  atLeast = 0
) {
  const [limit, setLimit] = useState(Math.max(ROWS_AT_ONCE, atLeast));
  if (limit >= rows.length) return { drawn: rows, end: { more: next } };
  const load = () => startTransition(() => setLimit(limit + ROWS_AT_ONCE));
  return {
    drawn: rows.slice(0, limit),
    end: { more: { state: 'idle', load } as const, growingFrom: limit }
  };
}
