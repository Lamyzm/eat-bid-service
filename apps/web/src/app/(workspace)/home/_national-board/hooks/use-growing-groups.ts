/**
 * @module 책임: 받은 묶음을 앞에서부터 몇 줄씩 나눠 붙이게 한다. 끝까지 붙인 뒤에는 받은 목록을 그대로 돌려줘, 뒤에 이어 받은 묶음은 나누지 않는다.
 */
'use client';

import { startTransition, useEffect, useState } from 'react';

import type { IntakeFeedGroup } from '@/api/intake';

import { groupsToFill } from '../utils/present-feed';

/** 한 번에 붙일 줄 수다. 한 건짜리 묶음만 이어져도 높은 창을 채운다. 창보다 짧게 붙이면 스크롤 막대가 사라졌다 돌아와 줄이 흔들린다. */
const ROWS_AT_ONCE = 16;

/**
 * `useDeferredValue` 하나로 미루면 나머지가 한 번에 붙는다. React는 그리기를 나눠도 붙이기와 자리 재기는 나누지 못해, 묶음이 많으면 그때 화면이 멈춘다. 그래서
 * 붙이는 일을 여러 번으로 나눈다.
 */
export function useGrowingGroups(groups: readonly IntakeFeedGroup[]): readonly IntakeFeedGroup[] {
  const [rows, setRows] = useState(ROWS_AT_ONCE);
  const count = groupsToFill(groups, rows);
  const isAll = count === groups.length;
  useEffect(() => {
    if (rows === Number.POSITIVE_INFINITY) return;
    startTransition(() => setRows(isAll ? Number.POSITIVE_INFINITY : rows + ROWS_AT_ONCE));
  }, [rows, isAll]);
  return isAll ? groups : groups.slice(0, count);
}
