/**
 * @module 책임: `낙찰 1위 업체` 칸의 갈래와 줄 — 1위의 이름과 건수, 그 아래 세 업체의 막대 — 을 정한다. 더 아래 순위와 내 사업장의 순위는 펼친 칸이 보인다. 순위는 응답이 매긴 것을 그대로
 * 쓰고 화면이 다시 세지 않는다(같은 건수면 같은 순위다).
 */
import type { MyWinnerRankingV1Response } from '@eatbid/contracts/api/v1/me';

import { formatCount } from '@/shared/lib/number-format';

import { firmNameOf } from '@/app/(workspace)/home/_utils/firm-name';

export interface RankRow {
  readonly key: string;
  /** 펼친 칸에서 고를 업체다. */
  readonly firmId: string;
  readonly rank: number;
  readonly name: string;
  readonly count: number;
  /** 1위를 1로 본 길이다. */
  readonly share: number;
  readonly mine: boolean;
}

export interface RankedView {
  readonly kind: 'ranked';
  readonly first: {
    readonly name: string;
    readonly count: number;
    readonly mine: boolean;
    /** 건수가 같은 업체가 더 있다. 앞에 세운 이름 하나만 1위로 읽히지 않게 말한다. */
    readonly tied: boolean;
  };
  /** 1위 다음 업체부터 순위 차례다. */
  readonly rows: readonly RankRow[];
}

/** 사업장이나 넣은 기록이 없거나 낙찰 업체가 아직 나오지 않았으면 `unranked`다. 셋 다 같은 자리에 전국 순위가 서므로 나누지 않는다. */
export type RankView = { readonly kind: 'unranked' } | RankedView;

/** 기본 칸이 1위 아래에 보이는 업체 수다. 자리가 좁으면 아래 줄부터 가려진다. */
export const FACE_ROWS = 3;

export function rankView(ranking: MyWinnerRankingV1Response): RankView {
  const [first, ...others] = ranking.top;
  if (first === undefined) return { kind: 'unranked' };
  return {
    kind: 'ranked',
    first: {
      name: firmNameOf(first.name),
      count: first.auctionCount,
      mine: first.businessId !== null,
      tied: others.some((entry) => entry.rank === first.rank)
    },
    rows: others
      .slice(0, FACE_ROWS)
      .map(({ supplierPartyId, rank, name, auctionCount, businessId }) => ({
        key: supplierPartyId,
        firmId: supplierPartyId,
        rank,
        name: firmNameOf(name),
        count: auctionCount,
        share: auctionCount / first.auctionCount,
        mine: businessId !== null
      }))
  };
}

/** 1위 이름 아래의 한 줄이다: `공동 1위, 내가 넣은 공고에서 697건`. */
export function firstCaption({ mine, tied, count }: RankedView['first']): string {
  const where = `내가 넣은 공고에서 ${formatCount(count)}`;
  return [mine ? '내 사업장' : null, tied ? '공동 1위' : null, where]
    .filter((part) => part !== null)
    .join(', ');
}
