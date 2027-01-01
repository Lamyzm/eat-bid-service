/**
 * @module 책임: 학교 하나에 지정한 업체들이 처음 회차부터 넣은 투찰(`listMyOrganizationBids`)을 호출자의 읽기 스냅샷에서 돌려주는 port와 record를 정의한다(#1612).
 */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { AuctionLedgerFactRecord } from "../../application/auction-ledger-reader";

export interface OrganizationOwnBidQuery {
  readonly organizationId: bigint;
  /** 이 시각 전에 개찰한 회차만이다. */
  readonly openedBefore: Temporal.Instant;
  /** 비어 있으면 투찰을 읽지 않는다. */
  readonly supplierPartyIds: readonly bigint[];
  /** 업체마다의 회차 상한이다. */
  readonly limit: number;
}

/** 업체 하나가 회차 하나에 낸 투찰이다. 쓸 수 있는 투찰률이 없으면 `ownLowestRate`가 null이고, 그래도 넣은 회차로 센다(장부와 같다). */
export type OrganizationOwnBidFact = Pick<AuctionLedgerFactRecord, "auctionAttemptId" | "baseAmount" | "plannedAmount" | "ownLowestRate" | "ownLowestAmount">;

export interface OrganizationOwnBidsOfSupplier {
  /** 개찰 늦은 순이다. */
  readonly bids: readonly OrganizationOwnBidFact[];
  /** 이 업체가 넣은 전체 회차 수다. `bids`가 `limit`에서 잘렸으면 그보다 크다. */
  readonly sampleCount: number;
}

export interface OrganizationOwnBidsRead {
  /** 회차 요약 활성 build다. 없으면 null이고 투찰도 비어 있다. */
  readonly roundSummaryBuildId: bigint | null;
  /** 넣은 회차가 없는 업체는 열쇠가 없다. */
  readonly bySupplier: ReadonlyMap<bigint, OrganizationOwnBidsOfSupplier>;
}

export interface OrganizationOwnBidReader {
  /** 기관이 없으면 null이다. 사업장 범위는 호출자가 같은 스냅샷에서 정해 넘긴다. */
  readOwnBids(snapshot: TransactionHandle, query: OrganizationOwnBidQuery): Promise<OrganizationOwnBidsRead | null>;
}
