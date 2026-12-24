/** @module 책임: 넣은 공고를 거르는 칩의 이름, 서버에 물을 거름, 건수를 정한다. 건수는 찾기 조건을 따르고 고른 칩은 따르지 않는다. */
import type { MyResultAuctionsV1Response, ValueMethod } from '@eatbid/contracts/api/v1/me';

import type { ResultAuctionFilter } from '@/api/account';

import { LIST_FILTERS } from '@/app/(workspace)/results/_utils/board-search';
import { countOf, RESULT_NAME, UNJUDGED } from '@/app/(workspace)/results/_utils/results';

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

/** @param picked 고른 칩이다. 찾기로 0건이 되어도 사라지지 않는다. */
export function listChips({ counts, compare }: Counted, method: ValueMethod, picked: ListFilter) {
  const differs = compare?.find((entry) => entry.method === method);
  const countFor = (filter: ListFilter): number | null => {
    if (filter === 'differs')
      return differs === undefined ? null : differs.replayOnly + differs.mineOnly;
    if (counts === undefined) return null;
    return filter === 'all' ? counts.total : countOf(counts, filter);
  };
  return LIST_FILTERS.map((value) => ({
    value,
    label: LABEL[value],
    count: countFor(value)
  })).filter(({ value, count }) => value === picked || !isUnjudged(value) || (count ?? 0) > 0);
}

function isUnjudged(filter: ListFilter): boolean {
  return UNJUDGED.some((result) => result === filter);
}
