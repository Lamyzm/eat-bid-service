/**
 * @module 책임: 묶음 하나의 공고 목록을 묻는 말을 정한다. 서버의 첫 읽기(`compare-list-loader.tsx`)와 브라우저의 이어 읽기가 같은 key를 쓰게 한곳에 둔다.
 */
import type { ResultAuctionList, ResultScope } from '@/api/account';

import type { CompareGroupKey } from './compare-groups';
import type { ReplayWins } from './present-missed';

/** 칸의 숫자와 막대가 `eatbid 추천`의 것이라 목록도 같은 값으로 거른다. 건수는 홈이 이미 셌으므로 묻지 않는다. */
export function compareList(group: CompareGroupKey): ResultAuctionList {
  return {
    filter: { kind: 'compare', compare: group, method: 'selected' },
    q: '',
    counts: false
  };
}

/** @param month 고른 달이다. null이면 홈이 센 1년이다. */
export function compareScope(
  businessIds: readonly string[],
  { fromMonth, throughMonth }: Pick<ReplayWins, 'fromMonth' | 'throughMonth'>,
  month: string | null = null
): ResultScope {
  return {
    businessIds,
    fromMonth: month ?? fromMonth,
    throughMonth: month ?? throughMonth
  };
}
