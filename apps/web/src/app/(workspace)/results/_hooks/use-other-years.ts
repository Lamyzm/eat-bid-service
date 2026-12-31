/** @module 책임: 지금 고른 기간과 표의 줄로 개찰일 열에 올해가 아닌 날짜가 설 수 있는지 읽는다. 판정은 `_utils/other-years`가 한다. */
'use client';

import { openingDay } from '../_utils/kst-text';
import { hasOtherYears } from '../_utils/other-years';
import { useBoardScope } from './use-board-scope';
import { usePeriod } from './use-period';

export function useOtherYears(rows: readonly { readonly openedAt: string }[]): boolean {
  const { thisMonth } = useBoardScope();
  const { span } = usePeriod();
  return hasOtherYears(
    span,
    rows.map(({ openedAt }) => openingDay(openedAt)),
    thisMonth
  );
}
