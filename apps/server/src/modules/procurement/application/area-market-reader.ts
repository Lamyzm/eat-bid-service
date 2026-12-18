/**
 * @module 책임: 심화 분석 지역 숫자(전국·지역 상세·내 지역)를 활성 참가제한지역 회차 mart(`eligibility_round`) build 하나에서 읽는 port와
 * record를 소유한다.
 *
 * 숫자는 표본 수와 함께 날것으로 온다. 50건 하한(`too-few`) 판정은 application이 한 곳에서 한다 — adapter마다 판정하면 같은 지역이 화면마다
 * 다르게 `–`가 된다(ADR 0121 결정 2).
 */
import type { BidRate, CanonicalDecimal, Money, Ratio, Temporal } from "@eatbid/domain";

import type { PercentagePointDifference } from "../domain/percentage-point-difference";
import type { CodeReferenceRecord } from "./auction-reader";
import type { AwardPointPeriod, AwardPointPeriodBounds } from "./award-points-reader";
import type { MartBuildLineage } from "./mart-build-lineage";

export type AreaPeriod = AwardPointPeriod;
export type AreaBaseAmountBand = "under-5m" | "5m-10m" | "10m-30m" | "30m-50m" | "50m-plus";

/** 기초금액 칸 하나의 경계다(아래 끝 포함, 위 끝 미포함, 마지막 칸은 위 끝 없음). */
export interface AreaBaseAmountBandBounds {
  readonly band: AreaBaseAmountBand;
  readonly min: Money;
  readonly max: Money | null;
}

/** 축마다 값 하나다. null은 그 축을 거르지 않는다는 뜻이다. */
export interface AreaConditions {
  readonly awardMethodId: bigint | null;
  readonly floorRate: BidRate | null;
  readonly itemId: bigint | null;
  readonly baseAmountBand: AreaBaseAmountBandBounds | null;
}

export interface AreaReferenceRecord {
  readonly area: CodeReferenceRecord;
  /** 같은 체계의 그 시도 `전체` 코드다. core에 없으면 null이다. */
  readonly sido: CodeReferenceRecord | null;
  readonly wholeSido: boolean;
}

/** 읽기 하나가 고정한 build다. 모든 문장이 이 build id를 그대로 받는다 — 문장마다 활성 build를 고르면 그 사이 활성화가 끼어 숫자가 섞인다. */
export interface AreaBuild {
  readonly lineage: MartBuildLineage;
  readonly asOf: Temporal.Instant;
  readonly bounds: Readonly<Record<AreaPeriod, AwardPointPeriodBounds>>;
}

/** 표본 하나의 가운데값과 그 표본 수다. 표본이 없으면 값이 null이다. */
export interface AreaMedianSample<Value> {
  readonly value: Value | null;
  readonly count: number;
}

export interface AreaBelowFloorSample {
  readonly ratio: Ratio | null;
  readonly belowFloorBidCount: number;
  readonly bidCount: number;
  /** 하한미달을 셀 수 있었던 공고 수다. */
  readonly count: number;
}

export interface AreaNumbersRecord {
  readonly auctionCount: number;
  readonly organizationCount: number;
  readonly aboveFloorPp: AreaMedianSample<PercentagePointDifference>;
  readonly participants: AreaMedianSample<CanonicalDecimal>;
  readonly belowFloor: AreaBelowFloorSample;
  readonly jointAreaCount: number;
  readonly withWholeSidoCount: number;
}

/**
 * 조건 축 하나의 값마다 그 값으로 바꿨을 때 남는 공고 수(`count`, 다른 축은 지금 그대로)와, 그 축을 뺐을 때 남는 수(`withoutAxis`)다.
 * 값 목록은 그 지역·기간에 한 번이라도 나온 값이다.
 */
export interface AreaAxisCounts<Key> {
  readonly options: readonly { readonly key: Key; readonly label: string | null; readonly count: number }[];
  readonly withoutAxis: number;
}

export interface AreaFacetCountsRecord {
  readonly periods: Readonly<Record<AreaPeriod, number>>;
  readonly awardMethods: AreaAxisCounts<bigint>;
  readonly floorRates: AreaAxisCounts<BidRate>;
  readonly items: AreaAxisCounts<bigint>;
  /** 기초금액은 칸이 고정이라 칸 이름으로 센다(빠진 칸은 0). */
  readonly baseAmountBands: AreaAxisCounts<AreaBaseAmountBand>;
}

export interface AreaMonthRecord {
  readonly month: string;
  readonly auctionCount: number;
  readonly aboveFloorPp: AreaMedianSample<PercentagePointDifference>;
}

export interface AreaDistributionRecord {
  /** `edges` 사이 구간마다의 수다. 길이는 경계 수 + 1이다(맨 앞은 첫 경계 아래, 맨 뒤는 끝 경계 이상). */
  readonly binCounts: readonly number[];
  readonly sampleCount: number;
  readonly months: readonly AreaMonthRecord[];
}

export interface AreaOrganizationRecord {
  readonly organizationId: bigint;
  readonly label: string | null;
  readonly auctionCount: number;
  readonly awardedCount: number;
  readonly lastOpenedAt: Temporal.Instant;
}

export interface AreaWinnerRecord {
  readonly supplierPartyId: bigint;
  readonly label: string | null;
  readonly wonCount: number;
  readonly lastWonAt: Temporal.Instant;
}

/** 지역 하나의 전국 줄 숫자다. */
export interface NationalAreaNumbersRecord {
  readonly areaId: bigint;
  readonly auctionCount: number;
  readonly aboveFloorPp: AreaMedianSample<PercentagePointDifference>;
  readonly participants: AreaMedianSample<CanonicalDecimal>;
  /** 낙찰 판정이 있는 공고 수다. `auctionCount`는 유찰·결과 모름까지 센다. */
  readonly awardedCount: number;
}

/** 시도 하나(시도 `전체` 코드 접두사)의 숫자다. 시도 안 어느 코드든 포함한 공고를 한 번씩 센다. */
export interface NationalSidoNumbersRecord {
  readonly sidoId: bigint;
  readonly auctionCount: number;
  readonly participants: AreaMedianSample<CanonicalDecimal>;
  readonly awardedCount: number;
  readonly aboveFloorPp: AreaMedianSample<PercentagePointDifference>;
}

export interface NationalAreasRead {
  readonly areas: readonly NationalAreaNumbersRecord[];
  readonly sidos: readonly NationalSidoNumbersRecord[];
  readonly totalAuctionCount: number;
  readonly totalAwardedCount: number;
}

/** 시도 `전체` 코드와 그 도형 키, 그 시도 아래 코드들이다. */
export interface AreaCatalogGroupRecord {
  readonly sido: CodeReferenceRecord;
  readonly shapeKeys: readonly string[];
  readonly parts: readonly CodeReferenceRecord[];
}

export interface AreaCatalogRecord {
  readonly groups: readonly AreaCatalogGroupRecord[];
  /** 시도 `전체` 코드가 core에 없어 묶지 못한 코드다. */
  readonly ungrouped: readonly CodeReferenceRecord[];
}

/** 조건 없는 고정 기간 요약 한 줄이다(`eligibility_area_period_summary`). */
export interface AreaPeriodSummaryRecord {
  readonly areaId: bigint;
  readonly auctionCount: number;
  readonly aboveFloorPp: AreaMedianSample<PercentagePointDifference>;
}

/** 내 업체 하나가 이 지역 공고 하나에 넣은 가장 좋은 투찰이다. */
export interface AreaPartyBidRecord {
  readonly supplierPartyId: bigint;
  readonly auctionAttemptId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly aboveFloorPp: PercentagePointDifference | null;
  readonly won: boolean;
}

export interface AreaScope {
  readonly build: AreaBuild;
  readonly area: AreaReferenceRecord;
  readonly period: AreaPeriod;
  readonly conditions: AreaConditions;
}

export interface AreaMarketReader {
  /** 참가제한지역 체계의 코드만 찾는다. 다른 체계의 id면 null이다(AGENTS 6). */
  findAreas(areaIds: readonly bigint[]): Promise<ReadonlyMap<bigint, AreaReferenceRecord>>;
  /** 활성 build의 계보와 기간 경계다. 활성 build가 없으면 null이다. */
  activeBuild(): Promise<AreaBuild | null>;
  numbers(scope: AreaScope): Promise<AreaNumbersRecord>;
  facetCounts(scope: AreaScope): Promise<AreaFacetCountsRecord>;
  distribution(scope: AreaScope, edges: readonly PercentagePointDifference[]): Promise<AreaDistributionRecord>;
  organizations(scope: AreaScope, limit: number): Promise<readonly AreaOrganizationRecord[]>;
  winners(scope: AreaScope, limit: number): Promise<readonly AreaWinnerRecord[]>;
  national(build: AreaBuild, period: AreaPeriod, conditions: AreaConditions): Promise<NationalAreasRead>;
  /** 참가제한지역 체계 전체를 시도로 묶고 도형 매핑(build 기준 시각에 유효한 검토된 매핑)을 붙인다. */
  catalog(asOf: Temporal.Instant): Promise<AreaCatalogRecord>;
  periodSummaries(build: AreaBuild, period: AreaPeriod, areaIds: readonly bigint[]): Promise<readonly AreaPeriodSummaryRecord[]>;
  /**
   * 지금 열린 공고 수다. 열림은 넣을 공고 목록과 같은 정의(활성 열린 공고 스냅샷의 공고마다 가장 나중 관측, 마감 전, 취소 아님)이고 지역은
   * 그 관측의 공고 조건 개정본에 붙은 참가제한지역 코드 정확 일치다. 줄은 (지역, 기관)마다다.
   */
  openCounts(areaIds: readonly bigint[], asOf: Temporal.Instant): Promise<readonly { readonly areaId: bigint; readonly organizationId: bigint; readonly count: number }[]>;
  partyBids(scope: AreaScope, supplierPartyIds: readonly bigint[], limit: number): Promise<readonly AreaPartyBidRecord[]>;
}

