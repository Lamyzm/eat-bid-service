/**
 * @module 책임: 학교 머리의 사실 넷(하한율·공고·보통 참여·기초금액 가운데)을 지난 공고 조건으로 거른 공고에서 낸다. 시안 core9처럼 머리 숫자가
 * 그림·표와 같은 조건을 따라 바뀌어, 머리와 그림이 서로 다른 공고를 세지 않게 한다.
 *
 * 가운데는 아래쪽 가운데(정렬 뒤 `(n−1)/2` 번째)라 늘 실제 공고 하나의 값이다 — 서버 요약의 `percentile_disc(0.5)`와 같은 정의다. 기초금액은
 * 그 공고의 글을 그대로 쓰고 금액을 셈하지 않는다.
 */
import { formatCount } from '@/shared/lib/number-format';

import type {
  PastRow,
  PastView
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import type { PastConditions } from './filter-past';

export interface HeadingFact {
  readonly term: string;
  readonly detail: string;
}

function lowerMiddle<T>(items: readonly T[], order: (left: T, right: T) => number): T | null {
  if (items.length === 0) return null;
  return items.toSorted(order)[Math.floor((items.length - 1) / 2)] ?? null;
}

/** 머리 사실 넷이다. 시안처럼 두 쌍(하한율·공고 / 보통 참여·기초금액 가운데)으로 묶는다. */
export function headingFacts(
  view: PastView,
  conditions: PastConditions,
  rows: readonly PastRow[]
): readonly (readonly [HeadingFact, HeadingFact])[] {
  const rate = view.rates.find((choice) => choice.value === conditions.rate);
  const counted = rows.flatMap((row) => (row.bidders === null ? [] : [row.bidders]));
  const participants = lowerMiddle(counted, (left, right) => left - right);
  const base = lowerMiddle(rows, (left, right) => left.base - right.base);
  return [
    [
      { term: '하한율', detail: rate?.text ?? '–' },
      { term: '공고', detail: formatCount(rows.length) }
    ],
    [
      { term: '보통 참여', detail: participants === null ? '–' : formatCount(participants, '곳') },
      { term: '기초금액 가운데', detail: base?.baseText ?? '–' }
    ]
  ];
}
