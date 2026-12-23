/** @module 책임: `오늘 전국 낙찰 1위` 칸의 1위와 그 아래 줄을 정한다. 순위는 응답이 매긴 것을 그대로 쓴다(같은 건수면 같은 순위다). */
import type { TodayWinnersRead } from '@/api/intake';

import { firmNameOf } from '@/app/(workspace)/home/_utils/firm-name';
import type { RankRow } from './present-ranking';

export type TodayWinnersView =
  /** 오늘 낙찰 업체가 정해진 결과가 아직 없다. */
  | { readonly kind: 'no-results' }
  | {
      readonly kind: 'ranked';
      readonly first: { readonly name: string; readonly count: number };
      /** 오늘 나온 결과 전체의 수다. 1위의 건수를 이 가운데 몇 건인지로 말한다. */
      readonly results: number;
      readonly rows: readonly RankRow[];
    };

export function todayWinnersView({ winners }: TodayWinnersRead): TodayWinnersView {
  const [first, ...others] = winners.top;
  if (first === undefined) return { kind: 'no-results' };
  return {
    kind: 'ranked',
    first: { name: firmNameOf(first.name), count: first.auctionCount },
    results: winners.results,
    rows: others.map(({ supplierPartyId, rank, name, auctionCount }) => ({
      key: supplierPartyId,
      rank,
      name: firmNameOf(name),
      count: auctionCount,
      share: auctionCount / first.auctionCount,
      mine: false,
      pinned: false
    }))
  };
}
