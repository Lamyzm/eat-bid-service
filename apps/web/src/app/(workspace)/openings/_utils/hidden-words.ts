/** @module 책임: 그림에 그리지 않는 공고의 종류를 부르는 이름과, 그 공고가 몇 건인지 알리는 한마디를 정한다. */
import { formatCount } from '@/shared/lib/number-format';

import type { DayView } from './day-view';
import type { HiddenKind } from './opening-notice';

export const HIDDEN_TITLES: Readonly<Record<HiddenKind, string>> = {
  scheduled: '개찰 전',
  'roster-pending': '명단 나오기 전',
  failed: '유찰',
  unknown: '결과 모름',
  'other-rate': '하한율이 다른 공고'
};

/** 아직 개찰하지 않은 공고가 있으면 그 수를 먼저 말한다. 없는 공고가 하나도 없으면 null이다. */
export function hiddenText({ hidden, hiddenCount }: DayView): string | null {
  if (hiddenCount === 0) return null;
  const scheduled = hidden.find(({ kind }) => kind === 'scheduled')?.items.length ?? 0;
  return scheduled > 0
    ? `${HIDDEN_TITLES.scheduled} ${formatCount(scheduled)}`
    : `그림에 없는 ${formatCount(hiddenCount)}`;
}
