/**
 * @module 책임: 업체 상세·업체 찾기의 읽기 port — 업체 머리, 업체 회차의 묶음·요약·넣은 공고 한 쪽, 이름 검색 — 와 그 record,
 * 그리고 검색 하루 횟수를 세는 port를 소유한다(#936, ADR 0099).
 */
import type { BaseRelativeBidRate, BidRate, Temporal } from "@eatbid/domain";

import type { CodeReferenceRecord } from "./auction-reader";
import type { KstMonth } from "../domain/kst-month";
import type { MartBuildLineage } from "./mart-build-lineage";
import type { FirmRoundBasis, FirmRoundSource } from "../shared/firm-round/application/firm-round-source";

/** 개찰 시각 반열림 창 `[openedFrom, openedBefore)`다. 기관 장부와 같은 식으로 정한다. */
export interface FirmOpenedRange {
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
}

/** 거르는 축이다. null은 그 축을 거르지 않는다는 뜻이다. */
export interface FirmBundleAxes {
  readonly awardMethodId: bigint | null;
  readonly floorRate: BidRate | null;
}

/** 한 업체·한 창·한 묶음의 읽기 범위다. */
export interface FirmReadScope extends FirmBundleAxes {
  readonly rounds: FirmRoundSource;
  readonly supplierPartyId: bigint;
  readonly range: FirmOpenedRange;
}

export interface FirmOrganizationRecord {
  readonly organizationId: bigint;
  /** 기관 식별 코드의 가장 나중 관측 라벨이다. 정체성이 아니다(AGENTS 2). */
  readonly name: string | null;
  readonly type: string;
}

export interface FirmBundleRecord {
  readonly awardMethod: CodeReferenceRecord | null;
  readonly floorRate: BidRate | null;
  readonly auctionCount: number;
}

export interface FirmResultCounts {
  readonly awarded: number;
  readonly aboveFloor: number;
  readonly belowFloor: number;
  readonly notAwarded: number;
  readonly unknown: number;
}

/** 묶음 범위 안의 셈이다. 달은 넣은 공고가 있는 달만이고 빈 달 채우기는 application이 한다. */
export interface FirmProfileFacts {
  readonly auctionCount: number;
  readonly results: FirmResultCounts;
  readonly wonBidRateMedian: BaseRelativeBidRate | null;
  readonly wonBidRateSampleCount: number;
  readonly participantMedian: number | null;
  readonly participantSampleCount: number;
  readonly months: readonly { readonly month: KstMonth; readonly auctionCount: number; readonly wonCount: number }[];
  readonly items: readonly { readonly item: CodeReferenceRecord | null; readonly auctionCount: number }[];
  readonly itemSampleCount: number;
  readonly topOrganizations: readonly FirmTopOrganizationRecord[];
  readonly topWinners: readonly FirmTopWinnerRecord[];
}

/** 자주 넣은 학교 한 줄이다. `lastOpenedAt`은 같은 범위에서 그 학교 공고에 넣은 마지막 개찰 시각이다(#1118). */
export interface FirmTopOrganizationRecord {
  readonly organization: FirmOrganizationRecord;
  readonly auctionCount: number;
  readonly wonCount: number;
  readonly lastOpenedAt: Temporal.Instant;
}

/**
 * 가져간 업체 한 줄이다. 낙찰 값은 같은 범위 전체에서 센다(#1118) — 넣은 공고 한 쪽에서 세면 줄이 잘린 업체는 일부로 가운데를 낸다.
 * `latestAwardedBidRates`는 낙찰 값을 아는 공고의 늦은 개찰부터 셋까지다.
 */
export interface FirmTopWinnerRecord {
  readonly supplierPartyId: bigint;
  readonly name: string | null;
  readonly auctionCount: number;
  readonly awardedBidRateMedian: BaseRelativeBidRate | null;
  readonly awardedBidRateSampleCount: number;
  readonly latestAwardedBidRates: readonly BaseRelativeBidRate[];
}

/** 업체 머리의 회차 쪽 사실이다. 창과 묶음과 무관하게 회차가 남은 24달 전체에서 읽는다. */
export interface FirmHeadFacts {
  readonly previousNames: readonly { readonly name: string; readonly lastSeenAt: Temporal.Instant }[];
  readonly lastBidAt: Temporal.Instant | null;
}

export type FirmBidResult = "awarded" | "above-floor" | "below-floor" | "not-awarded" | "unknown";

export interface FirmBidRecord {
  readonly auctionAttemptId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly organization: FirmOrganizationRecord;
  readonly awardMethod: CodeReferenceRecord | null;
  readonly floorRate: BidRate | null;
  readonly item: CodeReferenceRecord | null;
  readonly rosterSize: number;
  readonly submissionCount: number;
  readonly bidRate: BaseRelativeBidRate | null;
  readonly dayFloorBidRate: BaseRelativeBidRate | null;
  readonly awardedBidRate: BaseRelativeBidRate | null;
  readonly result: FirmBidResult;
  readonly winner: { readonly supplierPartyId: bigint; readonly name: string | null } | null;
}

export interface FirmBidsPageInput extends FirmReadScope {
  readonly awardedOnly: boolean;
  readonly organizationId: bigint | null;
  /** 앞 쪽 마지막 줄의 공고 id다. */
  readonly afterAuctionAttemptId: bigint | null;
  readonly limit: number;
}

/** `cursor-missing`은 커서의 공고가 이 범위에 없다는 뜻이다. */
export type FirmBidsPageRead =
  | { readonly kind: "page"; readonly rows: readonly FirmBidRecord[]; readonly totalCount: number }
  | { readonly kind: "cursor-missing" };

export interface FirmSearchRowRecord {
  readonly supplierPartyId: bigint;
  readonly name: string;
  readonly sameName: boolean;
  readonly lastBidAt: Temporal.Instant | null;
  readonly recentAuctionCount: number;
  readonly recentWonCount: number;
  readonly topOrganization: FirmOrganizationRecord | null;
}

export interface FirmSearchInput {
  readonly text: string;
  /** 앞 쪽 마지막 줄의 업체 id다. */
  readonly afterSupplierPartyId: bigint | null;
  readonly limit: number;
  /** 업체 회차를 읽을 기준이다. 활성 build가 없으면 null이고 지난 12달 셈이 0이다. */
  readonly rounds: FirmRoundSource | null;
  readonly recentRange: FirmOpenedRange;
  /** 가장 최근 상호를 거슬러 찾는 시작이다. 업체 회차 mart의 24달과 같게 둔다 — 그보다 오래 넣지 않은 업체는 상세가 비어 찾지 않는다. */
  readonly labelSince: Temporal.Instant;
}

export type FirmSearchRead =
  | { readonly kind: "page"; readonly rows: readonly FirmSearchRowRecord[]; readonly sameNameCount: number; readonly totalCount: number }
  | { readonly kind: "cursor-missing" };

export interface FirmDetailReader {
  /** 업체가 없으면 null이다. 이름은 가장 최근 명단 줄 상호다. */
  readHead(supplierPartyId: bigint): Promise<{ readonly supplierPartyId: bigint; readonly name: string | null } | null>;
  /** 업체 회차의 활성 build 계보와 그 뒤 수집까지 읽을 기준이다. 활성 build가 아직 없으면 null이다. */
  readRoundBasis(): Promise<FirmRoundBasis | null>;
  /** 주로 낸 지역을 정한 참가제한지역 회차 mart 활성 build 계보다. */
  readMainAreaLineage(): Promise<MartBuildLineage | null>;
  readHeadFacts(input: { readonly rounds: FirmRoundSource; readonly supplierPartyId: bigint }): Promise<FirmHeadFacts>;
  /**
   * 업체마다 주로 낸 지역이다(PDR-0027 결정 2). 창 안 그 업체 공고를 참가제한지역 회차 mart에서 짚어, 시군구를 가려 주는 공고가
   * `minimumAuctions` 이상이고 한 시군구가 `minimumShare` 이상이며 1·2순위가 같지 않을 때만 낸다. 정하지 못한 업체는 결과에 없다.
   * 업체 상세(한 곳)와 업체 찾기(한 쪽 100곳까지)가 같은 판정을 한 번의 질의로 읽는다(#1110).
   */
  readMainAreas(input: {
    readonly firmBuildId: bigint;
    readonly areaBuildId: bigint;
    readonly supplierPartyIds: readonly bigint[];
    readonly range: FirmOpenedRange;
    readonly minimumAuctions: number;
    readonly minimumShare: number;
  }): Promise<ReadonlyMap<bigint, CodeReferenceRecord>>;
  /** 창 안 묶음들이다. 넣은 공고 많은 순이고 `limit`까지다. */
  readBundles(input: { readonly rounds: FirmRoundSource; readonly supplierPartyId: bigint; readonly range: FirmOpenedRange; readonly limit: number }): Promise<readonly FirmBundleRecord[]>;
  /** 낙찰 방식 코드 참조다. 없는 코드면 null이다. */
  readAwardMethod(codeValueId: bigint): Promise<CodeReferenceRecord | null>;
  readProfileFacts(input: FirmReadScope & { readonly itemsFrom: Temporal.Instant; readonly topLimit: number }): Promise<FirmProfileFacts>;
  readBids(input: FirmBidsPageInput): Promise<FirmBidsPageRead>;
  search(input: FirmSearchInput): Promise<FirmSearchRead>;
}

/**
 * 검색 하루 횟수다. `consume`은 (계정, KST 날짜)의 횟수를 하나 올리고 올린 뒤의 수를 낸다. 이미 상한이면 올리지 않고 null이다 — 판정과
 * 증가가 한 문장이라 동시 요청이 상한을 넘기지 못한다.
 */
export interface FirmSearchUsageStore {
  consume(input: { readonly principalId: bigint; readonly dayKst: string; readonly limit: number }): Promise<number | null>;
  /** 올리지 않고 지금까지 센 수다. 줄이 없으면 0이다. */
  read(input: { readonly principalId: bigint; readonly dayKst: string }): Promise<number>;
}
