/** @module 책임: 견줘 볼 값 방식을 주소(`v`)에서 읽고 바꾼다. 여섯 칸이 한 방식을 함께 쓴다. `eatbid 추천`과 합친 방식이 주소에 있으면 `eatbid 추천`으로 읽는다. */
'use client';

import type { SelectableValueMethod, ValueMethod } from '@eatbid/contracts/api/v1/me';
import { useQueryState } from 'nuqs';
import { useCallback } from 'react';

import { mergedMethod } from '@/entities/value-method/utils/selected-source';

import { boardSearchParsers } from '../_utils/board-search';
import { useSelectedSource } from './use-selected-source';

export interface PickedMethod {
  readonly method: ValueMethod;
  /** `eatbid 추천`과 합친 방식이다. 섞였으면 null이다. */
  readonly sole: SelectableValueMethod | null;
  readonly pickMethod: (method: ValueMethod) => void;
}

/** @param own 고른 기간이 아닌 범위(열두 달·연도별)를 보는 칸이 그 범위에서 합친 방식이다. */
export function useMethod(own?: SelectableValueMethod | null | undefined): PickedMethod {
  const [picked, setPicked] = useQueryState('v', boardSearchParsers.v);
  const spanned = useSelectedSource().sole;
  const sole = own === undefined ? spanned : own;
  const pickMethod = useCallback((next: ValueMethod) => void setPicked(next), [setPicked]);
  return { method: mergedMethod(picked, sole), sole, pickMethod };
}
