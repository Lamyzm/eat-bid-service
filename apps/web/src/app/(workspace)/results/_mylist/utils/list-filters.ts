/** @module 책임: 넣은 공고를 거르는 칩의 이름, 서버에 물을 거름, 건수를 정한다. 건수는 찾기 조건을 따르고 고른 칩은 따르지 않는다. 어떤 칩이 서는지는 찾기와 무관하게 기간이 정한다. */
import type {
  MyResultAuctionsV1Response,
  MyResultFiguresWire,
  ValueMethod
} from '@eatbid/contracts/api/v1/me';

import type { ResultAuctionFilter } from '@/api/account';

import { LIST_FILTERS } from '@/app/(workspace)/results/_utils/board-search';
import {
  countOf,
  RESULT_NAME,
  UNJUDGED,
  type ResultCounts
} from '@/app/(workspace)/results/_utils/results';

export type ListFilter = (typeof LIST_FILTERS)[number];

const LABEL: Readonly<Record<ListFilter, string>> = {
  ...RESULT_NAME,
  all: '전체',
  differs: '결과가 달라진 공고'
};

export function auctionFilter(filter: ListFilter, method: ValueMethod): ResultAuctionFilter {
  switch (filter) {
    case 'all':
      return { kind: 'all' };
    case 'differs':
      return { kind: 'compare', compare: 'differs', method };
    default:
      return { kind: 'result', result: filter };
  }
}

type Counted = Pick<MyResultAuctionsV1Response, 'counts' | 'compare'>;

/**
 * 유찰·결과 모름·명단 나오기 전은 기간에 한 건도 없을 때만 숨긴다. 찾기로 0건이 되었다고 숨기면 칩 줄이 줄어 목록이 올라간다.
 * @param period 기간 전체의 수다. 아직 받지 못했으면 null이고, 그동안은 목록의 수로 정한다.
 * @param picked 고른 칩이다. 0건이어도 사라지지 않는다.
 */
export function listChips(
  { counts, compare }: Counted,
  {
    period,
    method,
    picked
  }: {
    readonly period: Pick<MyResultFiguresWire, 'entered' | keyof ResultCounts> | null;
    readonly method: ValueMethod;
    readonly picked: ListFilter;
  }
) {
  const differs = compare?.find((entry) => entry.method === method);
  const countFor = (filter: ListFilter): number | null => {
    if (filter === 'differs')
      return differs === undefined ? null : differs.replayOnly + differs.mineOnly;
    if (counts === undefined) return null;
    return filter === 'all' ? counts.total : countOf(counts, filter);
  };
  const periodCount = (filter: ListFilter): number | undefined => {
    if (period === null || filter === 'differs') return undefined;
    return filter === 'all' ? period.entered : countOf(period, filter);
  };
  return LIST_FILTERS.map((value) => ({
    value,
    label: LABEL[value],
    count: countFor(value),
    widest: periodCount(value)
  })).filter(
    ({ value, count, widest }) =>
      value === picked || !isUnjudged(value) || Math.max(count ?? 0, widest ?? 0) > 0
  );
}

function isUnjudged(filter: ListFilter): boolean {
  return UNJUDGED.some((result) => result === filter);
}
