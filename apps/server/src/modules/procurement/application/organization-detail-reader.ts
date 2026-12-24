/**
 * @module 책임: 학교(구매기관) 상세의 공개 사실 읽기 port — 기관 머리·지난 창의 참가제한지역·요약과 자주 넣는 업체 — 와 그 record를 소유한다.
 */
import type { Money, Temporal } from "@eatbid/domain";

import type { AnalysisItemFilter } from "./analysis-time-series-reader";
import type { CodeReferenceRecord } from "./auction-reader";
import type { MartBuildLineage } from "./mart-build-lineage";
import type { FirmRoundBasis } from "../shared/firm-round/application/firm-round-source";

/** 개찰 시각 창이다. 반열림 `[openedFrom, openedBefore)`이며 기관 장부와 같은 식으로 정한다. */
export interface OrganizationOpenedRange {
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
}

export interface OrganizationHeadRecord {
  readonly organizationId: bigint;
  /** 기관 식별 코드의 가장 나중 관측 라벨이다. 정체성이 아니다(AGENTS 2). */
  readonly name: string | null;
  readonly type: string;
}

/**
 * 창 안 회차 요약 활성 build 회차의 셈이다. 가운데 값은 아래쪽 가운데라 실제 회차 하나의 값이고, 셀 회차가 없으면 null이다. 참여 업체 수는
 * 참가제한지역 회차 mart에서 읽으며 명단을 관측하지 못한 회차는 뺀다.
 */
export interface OrganizationSummaryRecord {
  readonly auctionCount: number;
  readonly participantMedian: number | null;
  readonly participantSampleCount: number;
  readonly baseAmountMedian: Money | null;
  readonly baseAmountSampleCount: number;
}

export interface OrganizationProfileRead {
  readonly head: OrganizationHeadRecord;
  readonly areas: readonly { readonly area: CodeReferenceRecord; readonly auctionCount: number }[];
  readonly summary: OrganizationSummaryRecord;
  readonly roundSummaryLineage: MartBuildLineage | null;
  readonly eligibilityRoundLineage: MartBuildLineage | null;
}

/** 업체 하나의 셈이다. 정체성은 `supplierPartyId`이고 이름은 그 업체의 가장 최근 명단 줄 라벨이다. */
export interface OrganizationBidderRecord {
  readonly supplierPartyId: bigint;
  readonly name: string | null;
  readonly bidCount: number;
  readonly wonCount: number;
  /** 하한 이상(낙찰 + 하한 위)·하한 미달·판정 불가 공고 수다. `floorSplit`을 물었을 때만 있다(#1245). */
  readonly floorSplit?: { readonly above: number; readonly below: number; readonly undetermined: number };
}

export interface OrganizationBiddersRead {
  /** 업체 회차를 읽은 근거다. 활성 build가 없으면 null이고 줄이 없다. */
  readonly basis: FirmRoundBasis | null;
  /** 품목을 거른 요청에만 있다. 품목을 가른 회차 요약 활성 build이고, 없으면 null이고 줄이 없다. */
  readonly roundSummaryLineage?: MartBuildLineage | null;
  /** 넣은 공고 많은 순·낙찰 많은 순·업체 id 순으로 `limit`까지다. */
  readonly bidders: readonly OrganizationBidderRecord[];
  readonly bidderCount: number;
  readonly auctionCount: number;
}

export interface OrganizationDetailReader {
  /** 기관이 없으면 null이다. */
  readProfile(input: { readonly organizationId: bigint; readonly range: OrganizationOpenedRange }): Promise<OrganizationProfileRead | null>;
  /** 기관이 없으면 null이다. */
  readBidders(input: {
    readonly organizationId: bigint;
    readonly range: OrganizationOpenedRange;
    readonly limit: number;
    /** 품목 거름이다. 회차 요약의 품목 다리표로 가른다(분석 조건과 같은 뜻). */
    readonly itemFilter: AnalysisItemFilter;
    readonly floorSplit: boolean;
  }): Promise<OrganizationBiddersRead | null>;
}
