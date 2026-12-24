/** @module 책임: 고른 방식과 내 값의 결과가 어떻게 달랐는지로 거른 공고 목록을 읽는다. 고른 거름은 주소(`c`)에 있고, 고르지 않았으면 공고가 있는 첫 거름을 연다. */
'use client';

import type { ValueMethodFiguresWire } from '@eatbid/contracts/api/v1/me';
import { useQueryState } from 'nuqs';
import { useMemo } from 'react';

import { useMethod } from '@/app/(workspace)/results/_hooks/use-method';
import { useResultAuctions } from '@/app/(workspace)/results/_hooks/use-result-auctions';
import { boardSearchParsers } from '@/app/(workspace)/results/_utils/board-search';
import { compareChips, openCompare } from '../utils/compare-chips';

/** @param figures 새 기간의 숫자를 받는 동안 null이다. 어느 칩을 열지 모르므로 목록도 그때까지 묻지 않는다. */
export function useCompared(figures: ValueMethodFiguresWire | null) {
  const { method } = useMethod();
  const [asked, setAsked] = useQueryState('c', boardSearchParsers.c);
  const chips = compareChips(figures);
  const compare = openCompare(chips, asked);
  const list = useMemo(
    () => ({ filter: { kind: 'compare', compare, method } as const, q: '', counts: false }),
    [compare, method]
  );
  return {
    chips,
    compare,
    pickCompare: (next: typeof compare) => void setAsked(next),
    listed: useResultAuctions(list, figures !== null || asked !== null)
  };
}
