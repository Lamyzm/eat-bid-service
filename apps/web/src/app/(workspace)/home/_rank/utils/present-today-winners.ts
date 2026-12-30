/** @module 책임: `오늘 전국 낙찰 1위` 칸의 1위와 그 아래 줄을 정한다. 순위는 응답이 매긴 것을 그대로 쓴다(같은 건수면 같은 순위다). */
import type { TodayWinnersRead } from '@/api/intake';

import { formatCount } from '@/shared/lib/number-format';

import { firmNameOf } from '@/app/(workspace)/home/_utils/firm-name';
import {
  isUnread,
  UNREAD_RESULTS_TEXT,
  type IntakeLane
} from '@/app/(workspace)/home/_utils/intake-mark';
import type { RankRow } from './present-ranking';

export type TodayWinnersView =
  /** 오늘 낙찰 업체가 정해진 결과가 아직 없다. `caption`은 언제 나오는지, 결과를 아직 읽지 못했으면 들어온 것이 없다고 말한다. */
  | { readonly kind: 'no-results'; readonly caption: string }
  | {
      readonly kind: 'ranked';
      readonly first: string;
      /** 1위 이름 아래의 한 줄이다: `공동 1위, 개찰 결과 340건 중 14건 낙찰`. */
      readonly caption: string;
      /** 큰 이름 다음 업체부터다. */
      readonly rows: readonly RankRow[];
    };

/** `unreadLanes`는 소식을 읽지 못한 갈래다. */
export function todayWinnersView(
  { winners }: TodayWinnersRead,
  unreadLanes: readonly IntakeLane[]
): TodayWinnersView {
  const [first, ...others] = winners.top;
  if (first === undefined)
    return {
      kind: 'no-results',
      caption: isUnread(winners.results, 'results', unreadLanes)
        ? UNREAD_RESULTS_TEXT
        : '개찰이 끝나면 나와요'
    };
  const share = `개찰 결과 ${formatCount(winners.results)} 중 ${formatCount(first.auctionCount)} 낙찰`;
  return {
    kind: 'ranked',
    first: firmNameOf(first.name),
    caption: others[0]?.rank === first.rank ? `공동 1위, ${share}` : share,
    rows: others.map(({ supplierPartyId, rank, name, auctionCount }) => ({
      key: supplierPartyId,
      firmId: supplierPartyId,
      rank,
      name: firmNameOf(name),
      count: auctionCount,
      share: auctionCount / first.auctionCount,
      mine: false,
      pinned: false
    }))
  };
}
