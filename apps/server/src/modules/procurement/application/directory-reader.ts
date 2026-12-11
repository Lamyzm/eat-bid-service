/**
 * @module 책임: 머리 검색이 읽는 사실 — 기관 이름 목록, 지금 열린 공고, 참가제한지역별 닫힌 달 회차 수, 공고번호로 찾은 회차 — 의 port와
 * application record 형태를 소유한다(#321).
 */
import type { BidRate, Temporal } from "@eatbid/domain";

/** 기관 하나와 그 기관 코드의 최신 관측 라벨이다. 라벨은 표시·찾기용이고 정체성은 `organizationId`다(AGENTS 2). */
export interface OrganizationNameRecord {
  readonly organizationId: bigint;
  readonly label: string;
}

/** 지금 열린 공고 한 줄이다. 기관을 모르는 줄은 검색에 붙일 곳이 없어 port가 내지 않는다. */
export interface DirectoryOpenAuctionRecord {
  readonly auctionAttemptId: bigint;
  readonly organizationId: bigint;
  readonly title: string | null;
  readonly displayBidNo: string | null;
  readonly closesAt: Temporal.Instant | null;
  readonly floorRate: BidRate | null;
}

/** 참가제한지역별 회차 수를 세는 창이다. `buildId`가 답을 정하는 발행이라 장식자가 이것으로 재사용 키를 만든다(ADR 0113 결정 3). */
export interface AreaAuctionCountQuery {
  readonly roundSummaryBuildId: bigint;
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
  readonly floorRate: BidRate;
}

/** 공고번호 찾기다. `exact`는 끝자리 차수까지 붙인 번호, `prefix`는 앞부분(차수 없는) 번호다. 둘 중 하나만 온다. */
export type BidNumberLookup =
  | { readonly kind: "exact"; readonly displayBidNo: string }
  | { readonly kind: "prefix"; readonly displayBidNoPrefix: string };

export interface DirectoryAuctionRecord {
  readonly auctionAttemptId: bigint;
  readonly displayBidNo: string;
  readonly title: string;
  readonly organizationId: bigint | null;
  readonly organizationLabel: string | null;
  readonly announcedAt: Temporal.Instant | null;
  readonly deadlineAt: Temporal.Instant | null;
  readonly openedAt: Temporal.Instant | null;
}

export interface DirectoryReader {
  /** 모든 기관의 이름이다. 기관은 1만 곳 남짓이라 이름 거르기는 use case가 메모리에서 한다. */
  organizationNames(): Promise<readonly OrganizationNameRecord[]>;
  /** `asOf`에 열린 공고 전부다(활성 열린 공고 스냅샷, 열림 정의는 오늘 목록과 같다). */
  openAuctions(asOf: Temporal.Instant): Promise<readonly DirectoryOpenAuctionRecord[]>;
  /** 활성 회차 요약 발행이다. 없으면 null이고 지역 수는 셀 수 없다. */
  activeRoundSummaryBuildId(): Promise<bigint | null>;
  /** 참가제한지역 code value id마다 그 창의 회차 수다. 0건인 지역은 줄이 없다. */
  areaAuctionCounts(query: AreaAuctionCountQuery): Promise<ReadonlyMap<bigint, number>>;
  /** 공고번호가 맞는 회차들이다. 공고일 늦은 것부터, `limit`까지다. */
  auctionsByBidNumber(lookup: BidNumberLookup, limit: number): Promise<readonly DirectoryAuctionRecord[]>;
}
