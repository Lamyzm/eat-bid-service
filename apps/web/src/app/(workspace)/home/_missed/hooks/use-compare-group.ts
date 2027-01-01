/** @module 책임: 고른 묶음(eatbid 값만·내 값만·둘 다)을 주소(`compare`)에서 읽고 바꾼다. 칸을 닫았다 열거나 주소를 다시 열어도 고른 묶음이 남는다. */
'use client';

import { useQueryState } from 'nuqs';
import { useCallback } from 'react';

import type { CompareGroupKey } from '../utils/compare-groups';
import { COMPARE_SEARCH_KEY, compareGroupParser } from '../utils/compare-search';

export interface PickedGroup {
  readonly group: CompareGroupKey;
  readonly pickGroup: (group: CompareGroupKey) => void;
}

export function useCompareGroup(): PickedGroup {
  const [group, setGroup] = useQueryState(COMPARE_SEARCH_KEY, compareGroupParser);
  const pickGroup = useCallback((next: CompareGroupKey) => void setGroup(next), [setGroup]);
  return { group, pickGroup };
}
