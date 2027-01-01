/**
 * @module 책임: 학교의 처음 회차부터 지금까지(`listOrganizationRoundHistory`)가 읽는 사실 — 회차마다 개찰 시각·금액·하한율과 낙찰 결정, 결정이 없는 회차의 명단
 * 판정 재료 — 의 port와 record를 정의한다(#1612).
 */
import type { Temporal } from "@eatbid/domain";

import type { RoundSummaryBasis } from "../../../../platform/database/round-summary/round-summary-basis";
import type { AnalysisItemFilter } from "../../application/analysis-time-series-reader";
import type { AuctionLedgerFactRecord } from "../../application/auction-ledger-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";

export interface OrganizationRoundHistoryQuery {
  readonly organizationId: bigint;
  /** 이 시각 전에 개찰한 회차만이다. use case가 명단 공개 전 회차를 뺀 시각을 준다. */
  readonly openedBefore: Temporal.Instant;
  readonly itemFilter: AnalysisItemFilter;
  readonly limit: number;
}

/**
 * 회차의 결과를 정할 재료다. 낙찰 결정이 있으면 장부의 판정(`roundOutcomeOf`)이 명단의 다른 줄을 보지 않으므로 훑지 않는다. 그래서 회차가 많은 학교도 명단
 * 전체는 결정이 없는 회차만큼만 읽는다.
 */
export type OrganizationHistoryDecision =
  | { readonly kind: "decided"; readonly award: NonNullable<AuctionLedgerFactRecord["awardDecision"]> }
  | ({ readonly kind: "undecided" } & Pick<
    AuctionLedgerFactRecord,
    "rosterObserved" | "lowestValidRate" | "lowestValidAmount" | "validSupplierCount" | "soloBid"
  >);

export interface OrganizationHistoryRoundRead
  extends Pick<AuctionLedgerFactRecord, "auctionAttemptId" | "openedAt" | "baseAmount" | "plannedAmount" | "floorRate"> {
  readonly decision: OrganizationHistoryDecision;
}

export interface OrganizationRoundHistoryRead {
  /** 개찰 늦은 순이다. */
  readonly rounds: readonly OrganizationHistoryRoundRead[];
  /** 조건에 맞는 전체 회차 수다. `rounds`가 `limit`에서 잘렸으면 그보다 크다. */
  readonly sampleCount: number;
  readonly lineage: MartBuildLineage | null;
  /** 회차가 담은 결과 수집의 범위다. 활성 build가 없으면 null이다(ADR 0140). */
  readonly basis: RoundSummaryBasis | null;
}

export interface OrganizationRoundHistoryReader {
  /** 기관이 없으면 null이다. */
  readHistory(query: OrganizationRoundHistoryQuery): Promise<OrganizationRoundHistoryRead | null>;
}
