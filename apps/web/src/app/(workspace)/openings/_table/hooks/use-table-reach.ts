/**
 * @module 책임: 표에 몇 줄까지 붙였는지 센다. 2,000건이 넘는 날의 줄을 한꺼번에 붙이면 표를 여는 순간 화면이 멈추므로, 끝이 가까워질 때마다 이어 붙인다. 그림에 없는
 * 공고를 바로 볼 때만 끝까지 붙인다.
 */
'use client';

import { startTransition, useCallback, useState } from 'react';

import type { DayView } from '@/app/(workspace)/openings/_utils/day-view';

/** 높은 창의 표를 한 번에 채우고 남는 줄 수다. */
const LINES_AT_ONCE = 60;

/** @param jump 그림에 없는 공고로 건너뛴 횟수다. 0이면 건너뛰지 않은 것이다. */
export function useTableReach(view: DayView, jump: number) {
  const [reach, setReach] = useState({ view, jump: 0, limit: LINES_AT_ONCE });
  const jumped = jump !== 0 && jump !== reach.jump;
  if (jumped) setReach({ view, jump, limit: Number.POSITIVE_INFINITY });
  else if (reach.view !== view) setReach({ view, jump: reach.jump, limit: LINES_AT_ONCE });
  const grow = useCallback(
    () =>
      startTransition(() =>
        setReach((before) => ({ ...before, limit: before.limit + LINES_AT_ONCE }))
      ),
    []
  );
  return { limit: reach.limit, grow };
}
