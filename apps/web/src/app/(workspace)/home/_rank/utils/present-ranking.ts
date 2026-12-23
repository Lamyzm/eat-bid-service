/**
 * @module 책임: `낙찰 1위 업체` 칸의 갈래와 줄 — 1위의 이름과 건수, 2위부터의 막대, 순위 밖에 있는 내 사업장 — 을 정한다. 순위는 응답이 매긴 것을 그대로
 * 쓰고 화면이 다시 세지 않는다(같은 건수면 같은 순위다).
 */
import type { MyWinnerRankingV1Response, WinnerRankWire } from '@eatbid/contracts/api/v1/me';

import { shortFirmName } from '@/shared/lib/short-firm-name';

export const UNNAMED_FIRM = '이름 없는 업체';

export function firmNameOf(name: string | null): string {
  return name === null ? UNNAMED_FIRM : shortFirmName(name);
}

export interface RankRow {
  readonly key: string;
  readonly rank: number;
  readonly name: string;
  readonly count: number;
  /** 1위를 1로 본 길이다. */
  readonly share: number;
  readonly mine: boolean;
}

export type RankView =
  | { readonly kind: 'no-business' }
  | { readonly kind: 'no-entries' }
  | {
      readonly kind: 'ranked';
      readonly first: { readonly name: string; readonly count: number; readonly mine: boolean };
      readonly rows: readonly RankRow[];
    };

/** 기본 칸이 1위 아래에 보이는 순위 수다. 자리가 좁으면 아래 줄부터 가려진다. */
const FACE_RANKS = 7;

function rowOf(entry: WinnerRankWire, most: number): RankRow {
  return {
    key: entry.supplierPartyId,
    rank: entry.rank,
    name: firmNameOf(entry.name),
    count: entry.auctionCount,
    share: entry.auctionCount / most,
    mine: entry.businessId !== null
  };
}

export function rankView(
  ranking: MyWinnerRankingV1Response,
  businessName: (businessId: string) => string
): RankView {
  if (ranking.businesses.length === 0) return { kind: 'no-business' };
  const [first, ...others] = ranking.top;
  if (first === undefined) return { kind: 'no-entries' };
  const listed = others.slice(0, FACE_RANKS);
  const shown = new Set([first, ...listed].map((entry) => entry.businessId));
  const outside = ranking.businesses
    .filter((business) => business.rank !== null && !shown.has(business.businessId))
    .toSorted((left, right) => (left.rank ?? 0) - (right.rank ?? 0))[0];
  return {
    kind: 'ranked',
    first: {
      name: firmNameOf(first.name),
      count: first.auctionCount,
      mine: first.businessId !== null
    },
    rows: [
      ...listed.map((entry) => rowOf(entry, first.auctionCount)),
      ...(outside === undefined || outside.rank === null
        ? []
        : [
            {
              key: outside.businessId,
              rank: outside.rank,
              name: businessName(outside.businessId),
              count: outside.auctionCount,
              share: outside.auctionCount / first.auctionCount,
              mine: true
            }
          ])
    ]
  };
}
