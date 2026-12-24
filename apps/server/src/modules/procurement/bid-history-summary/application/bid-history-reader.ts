/**
 * @module 책임: 지난 1년 넣은 공고 요약이 읽는 사실 — 업체들이 창 안에 넣은 공고를 참가제한지역과 품목으로 센 업체마다의 수와 합친 수, 그 수를 낸 mart
 * build 계보 셋 — 의 port와 record를 정의한다(#1325).
 */
import type { AuctionItemAtom } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { CodeReferenceRecord } from "../../application/auction-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";

/** 한 범위(업체 하나 또는 업체 전부)가 넣은 서로 다른 공고를 센 수다. 칸의 뜻은 공개 계약 `BidHistoryTally`와 같다. */
export interface BidHistoryTallyRecord {
  readonly noticeCount: number;
  /** 많은 순이고 같으면 코드 순이다. */
  readonly areas: readonly { readonly area: CodeReferenceRecord; readonly count: number }[];
  readonly unknownAreaCount: number;
  /** 넣은 적 있는 원자만 `AUCTION_ITEM_ATOMS` 순서로 싣는다. */
  readonly items: readonly { readonly itemCodeValueId: bigint; readonly item: AuctionItemAtom; readonly count: number }[];
  readonly emptyItemCount: number;
  readonly unknownItemCount: number;
}

export interface BidHistoryTallies {
  /** 넣은 공고가 하나도 없으면 null이다. 업체 둘이 같은 공고에 넣어도 1로 센다. */
  readonly total: BidHistoryTallyRecord | null;
  /** 넣은 공고가 있는 업체만 있다. */
  readonly bySupplierParty: ReadonlyMap<bigint, BidHistoryTallyRecord>;
}

export interface BidHistoryRecord {
  /**
   * 근거 mart 셋 가운데 활성 build가 없는 것이 있으면 null이다. 지역이나 품목 근거가 없는 채로 세면 모든 공고가 "모름"으로 세어져, 읽지 못한 공고와
   * 아직 계산하지 않은 상태가 같은 수로 나간다(AGENTS 3).
   */
  readonly tallies: BidHistoryTallies | null;
  /** 넣은 공고를 고른 업체 회차 mart build다. */
  readonly firmRoundLineage: MartBuildLineage | null;
  /** 공고의 참가제한지역을 읽은 참가제한지역 회차 mart build다. */
  readonly eligibilityRoundLineage: MartBuildLineage | null;
  /** 공고의 품목을 읽은 회차 요약 mart build다. */
  readonly roundSummaryLineage: MartBuildLineage | null;
}

export interface BidHistoryReader {
  /** `[openedFrom, openedBefore)`에 개찰한 공고 가운데 업체들이 명단에 오른 공고를 센다. 소유 판정과 같은 스냅샷에서 부른다. */
  tally(snapshot: TransactionHandle, input: {
    readonly supplierPartyIds: readonly bigint[];
    readonly openedFrom: Temporal.Instant;
    readonly openedBefore: Temporal.Instant;
  }): Promise<BidHistoryRecord>;
}
