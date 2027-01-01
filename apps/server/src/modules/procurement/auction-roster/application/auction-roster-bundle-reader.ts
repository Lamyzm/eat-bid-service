/**
 * @module 책임: 여러 공고의 명단(`listAuctionRosters`)이 읽는 사실 — 공고마다 회차 요약(ADR 0140)이 고른 개정본의 개찰 시각·기초금액·예정가격·하한율·명단
 * 관측 여부와 명단 줄 — 의 port와 record를 정의한다(#1245).
 */
import type { BidRate, Money, ObservedBidRate, Temporal } from "@eatbid/domain";

import type { MartBuildLineage } from "../../application/mart-build-lineage";

export interface AuctionRosterBundleRowRecord {
  readonly supplierPartyId: bigint;
  readonly name: string | null;
  /** 업체가 넣은 금액(eaT `EFT_ALL_AMT`)이다. 관측하지 못했으면 null이다. */
  readonly submittedAmount: Money | null;
  /** 원천 투찰률(예정가격 대비)이다. 원천이 자리표시자를 보냈으면 null이다. */
  readonly bidRate: ObservedBidRate | null;
  readonly rank: number | null;
  readonly submittedAt: Temporal.Instant | null;
}

export interface AuctionRosterBundleRead {
  readonly auctionAttemptId: bigint;
  readonly openedAt: Temporal.Instant | null;
  readonly baseAmount: Money;
  readonly plannedAmount: Money | null;
  /** 공고가 적은 하한율(예정가격 대비)이다. 관측하지 못했으면 null이다. */
  readonly floorRate: BidRate | null;
  /** 개정본이 명단 블록을 관측했는지다. 관측하지 못했으면 줄이 없고 0곳과 다르다. */
  readonly rosterObserved: boolean;
  readonly rows: readonly AuctionRosterBundleRowRecord[];
}

export interface AuctionRosterBundleReader {
  /** 회차 요약(활성 build와 그 뒤 수집, ADR 0140)에 있는 공고만 돌려준다(격리된 회차 제외). 순서는 보장하지 않는다. */
  readRosters(auctionAttemptIds: readonly bigint[]): Promise<{
    readonly rosters: readonly AuctionRosterBundleRead[];
    readonly lineage: MartBuildLineage | null;
  }>;
}
