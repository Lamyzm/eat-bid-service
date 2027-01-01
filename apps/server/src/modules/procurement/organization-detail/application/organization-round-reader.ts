/**
 * @module 책임: 학교의 지난 회차(`listOrganizationRounds`)가 읽는 사실 — 창 안 학교 회차마다 장부와 같은 회차 사실·품목 원자·앞서 고른 회차의 명단 투찰률,
 * 품목별 회차 수와 회차 요약 build 계보 — 의 port와 record를 정의한다(#1245).
 */
import type { AuctionItemAtom } from "@eatbid/contracts";
import type { Money, ObservedBidRate, Temporal } from "@eatbid/domain";

import type { RoundSummaryBasis } from "../../../../platform/database/round-summary/round-summary-basis";
import type { AnalysisItemFilter } from "../../application/analysis-time-series-reader";
import type { AuctionLedgerFactRecord } from "../../application/auction-ledger-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";

export interface OrganizationRoundsQuery {
  readonly organizationId: bigint;
  /** 개찰 시각 반열림 창 `[openedFrom, openedBefore)`다. use case가 명단 공개 전 회차를 이미 뺀 끝을 준다. */
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
  readonly itemFilter: AnalysisItemFilter;
  /** mart `floor_rate`(numeric(6,3))와 견줄 하한율 글이다(예: `90.000`). null이면 거르지 않는다. */
  readonly floorRate: string | null;
  /** `limit`과 `pointsLimit`이 회차를 고르는 차례다. 이 시각에 가까운 회차부터 고르고, null이면 최근 회차부터 고른다. */
  readonly around: Temporal.Instant | null;
  readonly limit: number;
  /** 명단 투찰률을 읽을 회차 수다. 0이면 읽지 않는다. */
  readonly pointsLimit: number;
}

/** 명단 한 줄의 투찰이다. 기초금액 대비 %로 옮기는 셈은 use case가 장부와 같은 함수로 한다. */
export interface OrganizationRoundBidRecord {
  readonly supplierPartyId: bigint;
  readonly bidRate: ObservedBidRate;
  /** 명단에 적힌 금액이다. 원천이 금액을 주지 않은 줄이면 null이다. */
  readonly amount: Money | null;
}

export interface OrganizationRoundRead {
  /** 장부와 같은 회차 사실이다(`roundFactOf`, 낙찰 업체 후보 포함). */
  readonly fact: Omit<AuctionLedgerFactRecord, "supplierPartyId">;
  readonly items: readonly AuctionItemAtom[];
  /** `pointsLimit` 안의 회차에만 있다. 명단을 관측하지 못했으면 빈 배열이다. */
  readonly bids?: readonly OrganizationRoundBidRecord[];
}

export interface OrganizationRoundsRead {
  readonly rounds: readonly OrganizationRoundRead[];
  /** 조건(품목 포함)에 맞는 창 안 전체 회차 수다. `rounds`가 `limit`에서 잘렸으면 그보다 크다. */
  readonly sampleCount: number;
  /** 품목 거름을 뺀(하한율 거름은 건) 원자별 회차 수와 원자 없는 회차 수다. */
  readonly itemCounts: ReadonlyMap<AuctionItemAtom, number>;
  readonly itemUnobserved: number;
  readonly lineage: MartBuildLineage | null;
  /** 회차가 담은 결과 수집의 범위다. 활성 build가 없으면 null이다(ADR 0140). */
  readonly basis: RoundSummaryBasis | null;
}

export interface OrganizationRoundReader {
  /** 기관이 없으면 null이다. */
  readRounds(query: OrganizationRoundsQuery): Promise<OrganizationRoundsRead | null>;
}
