/**
 * @module 책임: 넣을 공고 조건 판의 칸마다 걸리는 공고 수를 활성 열린 공고 build에서 세는 port와 그 입력·결과 record를 정의한다.
 *
 * 목록 reader를 넓히지 않고 따로 둔다 — 목록은 줄과 값 칸을, 이쪽은 축마다 다른 조건으로 센 숫자를 내서 바뀌는 까닭이 다르다(03-work §3.3).
 */
import type { AuctionItemAtom } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import type { BidBoardDue } from "./bid-board-scope";

/**
 * 셀 때 쓰는 지역 집합은 use case가 미리 닫는다. "공고가 집합 C에 걸린다"는 목록과 같은 뜻이다 — C가 비지 않았고, 공고의 참가제한지역이 C와
 * 겹치거나 관측되지 않았다. 축마다 C가 다르다.
 */
export interface BidBoardFacetQuery {
  readonly asOf: Temporal.Instant;
  /** 계정 사업장 지역 전체다. 이 밖의 공고는 어느 칸에도 걸리지 않는다. */
  readonly scopeAreaIds: readonly bigint[];
  /** 모든 조건을 건 집합(고른 사업장 지역 ∩ 고른 참가제한지역)이다. `total`·품목·마감 칸이 쓴다. */
  readonly selectedAreaIds: readonly bigint[];
  /** 사업장 칸마다 집합(그 사업장 지역 ∩ 고른 참가제한지역)이다. 비면 그 사업장은 0건이다. */
  readonly businessAreaIds: readonly { readonly businessId: bigint; readonly areaIds: readonly bigint[] }[];
  /** 지역 칸으로 셀 지역(고른 사업장 지역)이다. 이 밖의 계정 지역 칸은 0건이다. */
  readonly areaCandidates: readonly bigint[];
  readonly itemAtoms: readonly AuctionItemAtom[] | null;
  readonly includeUnknownItem: boolean;
  readonly searchText: string | null;
  /** 고른 마감 칩의 창 끝이다. */
  readonly closesBefore: Temporal.Instant;
  /** 칩마다 창 끝이다(누적). 가장 긴 창이 목록 창 전체다. */
  readonly dues: readonly { readonly due: BidBoardDue; readonly closesBefore: Temporal.Instant }[];
  readonly floorRates: readonly string[];
}

export interface BidBoardFacetCounts {
  /** 센 활성 build다. 아직 없으면 null이고 모든 수가 0이다. */
  readonly openAuctionBuildId: bigint | null;
  readonly total: number;
  /** 0건 칸은 빠질 수 있다. 칸을 채우는 것은 use case다. */
  readonly byBusiness: ReadonlyMap<bigint, number>;
  readonly byArea: ReadonlyMap<bigint, number>;
  readonly byItem: ReadonlyMap<AuctionItemAtom, number>;
  readonly byDue: ReadonlyMap<BidBoardDue, number>;
}

export interface BidBoardFacetReader {
  count(query: BidBoardFacetQuery): Promise<BidBoardFacetCounts>;
}
