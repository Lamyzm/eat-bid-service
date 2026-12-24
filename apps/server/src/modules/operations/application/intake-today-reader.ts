/**
 * @module 책임: 오늘 수집이 읽는 회차 띠·시도별 건수·회차에 붙은 줄 record와, 활성 build 하나를 고정해 그것을 읽는 port를 정의한다(05 §5.5).
 *
 * 회차에 줄을 붙이는 규칙은 adapter SQL이 한 곳에서 소유한다 — 줄의 받은 시각 직전에 끝난 이 갈래의 발행 회차다. 받은 시각은 새 공고면 그 줄을 처음
 * 실은 build의 활성화, 결과면 명단을 처음 실은 발행이 끝난 시각이다(ADR 0139). 2026-12-16 운영 30일 실측에서 열린 공고 build 1,222개 중 1,217개가
 * 발행 연결(`mart.build.publication_id`)로 찾은 회차와 같았다.
 */
import type { AuctionItemAtom } from "@eatbid/contracts";
import type { BaseRelativeBidRate, BidRate, Money, Temporal } from "@eatbid/domain";

import type { RoundSummarySource } from "../../../platform/database/round-summary/round-summary-basis";
import type { MartBuildLineage } from "../../procurement/application/mart-build-lineage";

export type IntakeTodayKind = "notices" | "results";

export interface IntakeTodayCodeRecord {
  readonly codeValueId: bigint;
  readonly code: string;
  readonly scheme: string;
  readonly label: string | null;
}

export interface IntakeTodayRunRecord {
  /** 회차(workflow 하나)에서 가장 늦게 끝난 run의 id다. */
  readonly runId: string;
  readonly reconcile: boolean;
  readonly startedAt: Temporal.Instant;
  readonly endedAt: Temporal.Instant;
  /** 이 회차에 붙은 그 날 줄 수다(시도 거름 없음). */
  readonly count: number;
}

export interface IntakeTodaySidoRecord {
  readonly sido: IntakeTodayCodeRecord;
  readonly shapeKeys: readonly string[];
  readonly count: number;
}

/**
 * 참가제한지역 거름의 기준이다. 거름 없는 요청에서는 overview가 null을 낸다. `areaCount`는 고른 id 중 참가제한지역 체계에 속해 실제로 쓰인
 * 수(다른 체계의 id는 조용히 빠지므로 요청 수와 견줘 알 수 있다)이고, `unobservedCount`는 그 날 줄 중 제한지역을 관측하지 못해 거름 밖에
 * 둔 수다.
 */
export interface IntakeTodayEligibilityRecord {
  readonly areaCount: number;
  readonly unobservedCount: number;
}

export interface IntakeTodayOverviewRecord {
  readonly runs: readonly IntakeTodayRunRecord[];
  readonly sidos: readonly IntakeTodaySidoRecord[];
  readonly unknownRegionCount: number;
  /** 참가제한지역 거름을 보냈다면 거름을 통과한 줄 수이고, 아니면 그 날 갈래 전체 줄 수다. 회차 건수·시도별 건수도 같은 줄로 센다. */
  readonly sampleCount: number;
  readonly eligibility: IntakeTodayEligibilityRecord | null;
}

interface IntakeRowFacts {
  readonly auctionAttemptId: bigint;
  readonly organization: { readonly organizationId: bigint; readonly label: string | null } | null;
  readonly title: string | null;
  readonly displayBidNo: string | null;
  readonly sido: IntakeTodayCodeRecord | null;
  readonly sigungu: IntakeTodayCodeRecord | null;
  readonly baseAmount: Money | null;
  readonly floorRate: BidRate | null;
  /** eaT 품목 분류 라벨(관측 문자열)이다. 응답에는 요청이 `include=item`일 때만 싣는다. */
  readonly itemLabel: string | null;
}

/** 오늘 새 공고 줄의 공고 사실이다. 오늘 수집과 전국 현황판이 같은 줄을 같은 칸으로 읽는다. */
export interface IntakeNoticeFacts extends IntakeRowFacts {
  readonly kind: "notices";
  readonly closesAt: Temporal.Instant | null;
  readonly opensAt: Temporal.Instant | null;
}

/** 오늘 결과 줄의 공고 사실이다. */
export interface IntakeResultFacts extends IntakeRowFacts {
  readonly kind: "results";
  readonly openedAt: Temporal.Instant | null;
  readonly winner: { readonly supplierPartyId: bigint; readonly label: string | null } | null;
  readonly awardedBidRate: BaseRelativeBidRate | null;
  readonly listCount: number | null;
}

/** 줄이 붙은 회차다. 오늘 수집만 쓴다 — 전국 현황판은 받은 시각으로만 묶는다. */
interface IntakeTodayRunLink {
  readonly runId: string | null;
  /** 같은 회차·같은 시도 거름 안의 줄 수다. 화면의 `이 회차 N건`이다. */
  readonly runRowCount: number;
  readonly arrivedAt: Temporal.Instant;
}

export interface IntakeTodayNoticeRecord extends IntakeNoticeFacts, IntakeTodayRunLink {}
export interface IntakeTodayResultRecord extends IntakeResultFacts, IntakeTodayRunLink {}
export type IntakeTodayRowRecord = IntakeTodayNoticeRecord | IntakeTodayResultRecord;

/** 그 날의 반열림 구간 `[from, until)`과 관측 시각이다. 관측 시각 뒤에 끝난 회차는 보지 않는다. */
export interface IntakeTodayWindow {
  readonly from: Temporal.Instant;
  readonly until: Temporal.Instant;
  readonly asOf: Temporal.Instant;
}

export interface IntakeTodayScope {
  readonly kind: IntakeTodayKind;
  readonly buildId: bigint | null;
  /**
   * 결과 갈래가 읽을 회차 요약의 기준이다(ADR 0139). 이 use case는 스냅샷 하나를 열지 않고 문장을 나눠 읽으므로, 처음 읽은 기준을 문장마다 넘겨야 같은
   * 수집까지 센다. use case는 값을 풀어 보지 않는다. 새 공고 갈래이거나 활성 build가 없으면 null이다.
   */
  readonly rounds: RoundSummarySource | null;
  readonly window: IntakeTodayWindow;
  /**
   * eaT 참가제한지역(`eat:eligibility-area`) code value id 목록이다. null이면 거르지 않는다. 고른 코드를 하나라도 포함한 줄만 남기며 코드를
   * 시도 전체 코드로 넓히지 않는다(ADR 0048 결정 2). 공고지역 시도(`IntakeTodayPageQuery.sidoId`)와 다른 체계다(AGENTS 6).
   */
  readonly eligibilityAreaIds: readonly bigint[] | null;
}

/**
 * 새 공고 최근 목록의 거름이다(#1243). 품목은 원자 코드로만 거르고(열린 공고 목록과 같은 원자 다리표), 찾기는 제목·기관 이름·공고번호에서
 * 글자를 찾는다(열린 공고 목록의 `searchPredicate`와 같다). 결과 갈래에는 없다(계약이 막는다).
 */
export interface IntakeTodayRowFilter {
  readonly items: readonly AuctionItemAtom[] | null;
  /** `include`는 고른 품목과 함께 품목 미표시도, `only`는 품목 미표시만이다. */
  readonly itemUnknown: "include" | "only" | null;
  readonly searchText: string | null;
}

export const NO_INTAKE_TODAY_ROW_FILTER: IntakeTodayRowFilter = { items: null, itemUnknown: null, searchText: null };

export interface IntakeTodayPageQuery {
  readonly sidoId: bigint | null;
  readonly runId: string | null;
  /** 앞 쪽 마지막 줄의 공고 id다. */
  readonly cursor: bigint | null;
  /** 기본 읽기에서 회차마다 낼 줄 수다. `runId`가 있으면 쓰지 않는다. null이면 회차로 자르지 않는다(최근 목록). */
  readonly perRun: number | null;
  readonly limit: number;
  /** 새 공고 최근 목록의 거름이다. 회차 묶음 읽기는 거르지 않는다. */
  readonly filter?: IntakeTodayRowFilter;
}

export type IntakeTodayPage =
  | {
    readonly kind: "rows";
    readonly rows: readonly IntakeTodayRowRecord[];
    readonly hasMore: boolean;
    /** 쪽 크기와 상관없이 같은 거름(시도·회차·품목·찾기)을 통과한 줄 수다. */
    readonly total: number;
  }
  | { readonly kind: "cursor-missing" };

/** 오늘 나온 결과의 낙찰 업체 순위다. 결과 줄의 `winner`와 같은 열(eaT 낙찰 결정)로 센다. */
export interface IntakeTodayWinnersRecord {
  readonly results: number;
  readonly awarded: number;
  readonly top: readonly { readonly rank: number; readonly supplierPartyId: bigint; readonly label: string | null; readonly auctionCount: number }[];
}

/** 오늘 새 공고의 품목 원자별 수다. 원자 여덟 개를 모두 싣는다(0건 포함). */
export interface IntakeTodayItemCountsRecord {
  readonly items: readonly { readonly item: AuctionItemAtom; readonly count: number }[];
  readonly unknownItemCount: number;
}

/** 개찰 예정 수다. 그 날 공고가 없으면 `dayStart`가 null이다. */
export interface IntakeOpeningsRecord {
  /** 수를 센 회차 요약의 build다. 수와 같은 스냅샷에서 읽는다. */
  readonly lineage: MartBuildLineage;
  /** 고른 개찰일 0시(KST)다. 오늘 또는 창 안의 가장 이른 개찰일이다. */
  readonly dayStart: Temporal.Instant | null;
  readonly total: number;
  readonly sidos: readonly IntakeTodaySidoRecord[];
  readonly unknownRegionCount: number;
}

/** 갈래가 읽는 활성 build다. 한 요청의 모든 읽기가 이 하나를 받아, 읽는 사이에 새 수집이 끝나도 숫자와 줄이 같은 시점을 말한다. */
export interface IntakeTodayBuild {
  readonly lineage: MartBuildLineage;
  readonly rounds: RoundSummarySource | null;
}

export interface IntakeTodayReader {
  /** 갈래가 읽는 mart의 활성 build다. 없으면 null — 그때 줄은 없고 회차 띠만 있다. */
  activeBuild(kind: IntakeTodayKind): Promise<IntakeTodayBuild | null>;
  overview(scope: IntakeTodayScope): Promise<IntakeTodayOverviewRecord>;
  page(scope: IntakeTodayScope & { readonly buildId: bigint }, query: IntakeTodayPageQuery): Promise<IntakeTodayPage>;
  /** 오늘 결과 줄(참가제한지역 거름 포함, 시도 거름 없음)의 낙찰 업체 순위 앞 `limit`곳이다. */
  winners(scope: IntakeTodayScope & { readonly buildId: bigint }, limit: number): Promise<IntakeTodayWinnersRecord>;
  /** 오늘 새 공고 줄(참가제한지역 거름 포함, 시도·품목·찾기 거름 없음)의 품목 원자별 수다. */
  itemCounts(scope: IntakeTodayScope & { readonly buildId: bigint }): Promise<IntakeTodayItemCountsRecord>;
  /** 활성 새 공고 build에서 그 날 앞에 처음 보인 공고 가운데 가장 늦은 받은 시각이다. 없으면 null이다. */
  lastArrivalBefore(scope: IntakeTodayScope & { readonly buildId: bigint }): Promise<Temporal.Instant | null>;
  /**
   * 회차 요약에서 `[from, until)`에 개찰하는 공고 가운데 가장 이른 KST 개찰일의 공고 수와 공고지역 시도별 수다. 격리된 회차와 최신
   * 개정본의 eaT 상태 이름이 `공고취소`인 공고는 세지 않는다. 활성 build가 없으면 null이다.
   */
  openings(input: { readonly from: Temporal.Instant; readonly until: Temporal.Instant; readonly asOf: Temporal.Instant }): Promise<IntakeOpeningsRecord | null>;
}
