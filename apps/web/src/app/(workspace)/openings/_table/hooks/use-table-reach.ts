/**
 * @module 책임: 표에 몇 줄까지 붙였는지 센다. 2,000건이 넘는 날의 줄을 한꺼번에 붙이면 표를 여는 순간 화면이 멈추므로, 끝이 가까워질 때마다 이어 붙인다. 그림에 없는
 * 공고를 바로 볼 때만 끝까지 붙인다. 다시 보는 공고의 줄은 닫을 때 돌아갈 자리라 미리 붙인다.
 */
'use client';

import { startTransition, useCallback, useState } from 'react';

/** 높은 창의 표를 한 번에 채우고 남는 줄 수다. */
const LINES_AT_ONCE = 60;

/**
 * @param toHidden 그림에 없는 공고로 건너뛰는 중이다.
 * @param opened 다시 보는 공고가 몇째 줄인가다(1부터). 없으면 0이다.
 */
export function useTableReach(toHidden: boolean, opened: number) {
  const [limit, setLimit] = useState(LINES_AT_ONCE);
  if (toHidden && Number.isFinite(limit)) setLimit(Number.POSITIVE_INFINITY);
  else if (opened > limit) setLimit(opened + LINES_AT_ONCE);
  const grow = useCallback(
    () => startTransition(() => setLimit((before) => before + LINES_AT_ONCE)),
    []
  );
  return { limit, grow };
}
