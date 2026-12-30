/**
 * @module 책임: `낙찰 1위 업체` 칸의 갈래와 줄 — 1위의 이름과 건수, 2위부터의 막대, 자리가 좁아도 남길 내 사업장 — 을 정한다. 순위는 응답이 매긴 것을 그대로
 * 쓰고 화면이 다시 세지 않는다(같은 건수면 같은 순위다).
 */
import type { MyWinnerRankingV1Response, WinnerRankWire } from '@eatbid/contracts/api/v1/me';

import { formatCount } from '@/shared/lib/number-format';

import { firmNameOf } from '@/app/(workspace)/home/_utils/firm-name';

export interface RankRow {
  readonly key: string;
  /** 펼친 칸에서 고를 업체다. eaT 명단에서 아직 찾지 못한 내 사업장은 null이고, 눌러도 칸만 열린다. */
  readonly firmId: string | null;
  readonly rank: number;
  readonly name: string;
  readonly count: number;
  /** 1위를 1로 본 길이다. */
  readonly share: number;
  readonly mine: boolean;
  /** 자리가 좁아 아래 줄을 가려도 남는 줄이다. 1위가 아닌 내 사업장 가운데 순위가 가장 높은 곳 하나다. */
  readonly pinned: boolean;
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
  /** 2위부터 순위 차례다. 내 사업장이 이보다 뒤에 있으면 맨 끝에 붙는다. */
  readonly rows: readonly RankRow[];
}

/** 사업장이나 넣은 기록이 없거나 낙찰 업체가 아직 나오지 않았으면 `unranked`다. 셋 다 같은 자리에 전국 순위가 서므로 나누지 않는다. */
export type RankView = { readonly kind: 'unranked' } | RankedView;

/** 기본 칸이 1위 아래에 보이는 순위 수다. 자리가 좁으면 아래 줄부터 가려진다. */
const FACE_RANKS = 7;

function rowOf(entry: WinnerRankWire, most: number, pinned: string | undefined): RankRow {
  return {
    key: entry.supplierPartyId,
    firmId: entry.supplierPartyId,
    rank: entry.rank,
    name: firmNameOf(entry.name),
    count: entry.auctionCount,
    share: entry.auctionCount / most,
    mine: entry.businessId !== null,
    pinned: entry.businessId !== null && entry.businessId === pinned
  };
}

export function rankView(
  ranking: MyWinnerRankingV1Response,
  businessName: (businessId: string) => string,
  businessFirm: (businessId: string) => string | null
): RankView {
  const [first, ...others] = ranking.top;
  if (first === undefined) return { kind: 'unranked' };
  const listed = others.slice(0, FACE_RANKS);
  const best = ranking.businesses
    .flatMap(({ businessId, rank, auctionCount }) =>
      rank === null || businessId === first.businessId ? [] : [{ businessId, rank, auctionCount }]
    )
    .toSorted((left, right) => left.rank - right.rank)[0];
  const rows = listed.map((entry) => rowOf(entry, first.auctionCount, best?.businessId));
  const outside: readonly RankRow[] =
    best === undefined || rows.some((row) => row.pinned)
      ? []
      : [
          {
            key: best.businessId,
            firmId: businessFirm(best.businessId),
            rank: best.rank,
            name: businessName(best.businessId),
            count: best.auctionCount,
            share: best.auctionCount / first.auctionCount,
            mine: true,
            pinned: true
          }
        ];
  return {
    kind: 'ranked',
    first: {
      name: firmNameOf(first.name),
      count: first.auctionCount,
      mine: first.businessId !== null,
      tied: others.some((entry) => entry.rank === first.rank)
    },
    rows: [...rows, ...outside]
  };
}

/** 1위 이름 아래의 한 줄이다: `공동 1위, 최근 1년 내가 넣은 공고에서 697건`. */
export function firstCaption({ mine, tied, count }: RankedView['first']): string {
  const where = `최근 1년 내가 넣은 공고에서 ${formatCount(count)}`;
  return [mine ? '내 사업장' : null, tied ? '공동 1위' : null, where]
    .filter((part) => part !== null)
    .join(', ');
}
