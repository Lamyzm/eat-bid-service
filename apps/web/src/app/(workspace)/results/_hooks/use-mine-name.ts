/** @module 책임: 값 옆에 적을 내 사업장 이름을 정한다. 사업장이 한 곳인 계정은 이름 대신 `내 값`이라고 부른다. */
'use client';

import type { BusinessNames } from '../_utils/board-businesses';
import { useBoardBusinesses } from './use-board-businesses';

const ONLY: BusinessNames = () => '내 값';

export function useMineName(): BusinessNames {
  const { businesses, nameOf } = useBoardBusinesses();
  return businesses.length === 1 ? ONLY : nameOf;
}
