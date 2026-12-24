/** @module 책임: 견줘 볼 값 방식을 주소(`v`)에서 읽고 바꾼다. 여섯 칸이 한 방식을 함께 쓴다. */
'use client';

import type { ValueMethod } from '@eatbid/contracts/api/v1/me';
import { useQueryState } from 'nuqs';
import { useCallback } from 'react';

import { boardSearchParsers } from '../_utils/board-search';

export interface PickedMethod {
  readonly method: ValueMethod;
  readonly pickMethod: (method: ValueMethod) => void;
}

export function useMethod(): PickedMethod {
  const [method, setMethod] = useQueryState('v', boardSearchParsers.v);
  const pickMethod = useCallback((next: ValueMethod) => void setMethod(next), [setMethod]);
  return { method, pickMethod };
}
