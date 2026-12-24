/** @module 책임: 분석 시간축 조회 port와 기관 실제 점·비교군 밀도·달별 보유율의 application record를 소유한다. */
import { CODE_SCHEME_NAMES, type AuctionItemAtom, type MartCoverage } from "@eatbid/contracts";
import type { BaseRelativeBidRate, ObservedBidRate, Temporal } from "@eatbid/domain";
import type { KstMonth } from "../domain/kst-month";
import type { BaseAmountRange } from "../shared/base-amount-near/application/base-amount-range";
import type { MartBuildLineage } from "./mart-build-lineage";

/**
 * eaT 공고지역 축이다. 시도와 시군구는 **서로 다른 code scheme**이라 코드값 id만으로는 어느 체계의
 * 구역인지 말하지 않는다. mart도 같은 이유로 두 열이며, 어느 열을 걸지는 이 체계가 정한다(AGENTS 6).
 */
export type AnalysisRegionScheme =
  | typeof CODE_SCHEME_NAMES.auctionLocationSido
  | typeof CODE_SCHEME_NAMES.auctionLocationSigungu;

/** 비교 모집단이다. 전국은 좁히지 않고, 지역은 체계와 코드값을 함께 가져야 뜻이 닫힌다. */
export type AnalysisComparisonScope =
  | { readonly kind: "national" }
  | { readonly kind: "region"; readonly scheme: AnalysisRegionScheme; readonly codeValueId: bigint };

/**
 * 품목 조건이다. 값은 `eatbid:auction-item` 원자이며 다리표(`org_round_summary_item`)로 건다. 원천 라벨
 * 한 문자열이 원자 여럿이라 단일 열은 "첫 원자"라는 거짓 정체성을 만든다(AGENTS 2, EAT-256).
 *
 * `unknown`은 다리 행이 아예 없는 회차다 — 공고가 품목을 말하지 않은 것이며 우리가 못 읽은 것이
 * 아니다(2026-09-18 운영 실측 33.4%, `build_vocabulary_gap` 0행).
 *
 * `withReadings`면 공고 글에서 읽어 낸 품목도 본다(ADR 0138). 이때 `unknown`은 읽어 낸 품목도 없는 회차다. 전체(`all`)에서도 뜻이 있다 — 품목별
 * 건수가 읽어 낸 품목까지 센다.
 */
export type AnalysisItemFilter =
  | { readonly kind: "all"; readonly withReadings?: boolean }
  | { readonly kind: "atoms"; readonly atoms: readonly AuctionItemAtom[]; readonly unknown: boolean; readonly withReadings?: boolean }
  | { readonly kind: "unknown"; readonly withReadings?: boolean };

/**
 * 값 축이다. `assessment`는 예정가격 대비 낙찰 사정률(`awarded_assessment_rate`), `base`는 기초금액 대비 낙찰률(`awarded_bid_rate`)이다.
 * 기초금액 축은 예정가격을 아는 회차만 값이 있으므로 그 축을 고르면 모집단이 그만큼 준다.
 */
export type AnalysisRateBasis = "assessment" | "base";

/**
 * 값 하나와 그 축이다. 축을 값에 붙여 나르는 이유는 두 축의 분모가 달라서다 — 축 없는 수 하나로 나르면 사정률과 기초금액 대비 값이
 * 같은 칸에서 비교된다. 사정률은 소수 셋째(`numeric(15,3)`), 기초금액 대비는 넷째(`numeric(9,4)`)다.
 */
export type AnalysisAxisRate =
  | { readonly basis: "assessment"; readonly rate: ObservedBidRate }
  | { readonly basis: "base"; readonly rate: BaseRelativeBidRate };


/**
 * 두 집단에 **똑같이** 적용되는 조건이다. 기관 쪽에만 걸리는 것은 `targetOrganizationId` 하나다 —
 * 품목까지 공통으로 옮긴 것이 PDR-0007이며, 조건 막대가 말하는 품목과 그린 구름이 어긋나지 않게 한다.
 *
 * 기간은 양끝을 포함한 KST 달력일이 아니라 **반열림 instant 구간**이다. 달력일을 어디서 시각으로 바꿀지는
 * 한 곳에서만 정해야 하고 그 자리는 use case다 — 조회가 날짜를 다시 해석하면 같은 요청이 두 경계를 갖는다.
 * 시각으로 좁히면 `opened_at`에 함수를 씌우지 않으므로 분석 코호트 인덱스의 범위 스캔도 그대로 산다.
 *
 * `timeResolution`과 `rateBinWidthMilli`는 화면이 보낸 희망값이 아니라 **use case가 정해 내려보낸 눈금**이다.
 * 칸을 접는 일은 SQL이 하고(전국 5.7년이 23만 회차다) 무엇을 접을지는 application이 정한다.
 */
export interface AnalysisCohortQuery {
  readonly targetOrganizationId: bigint;
  /** 지금 보고 있는 회차다. 두 집단 모두에서 뺀다 — 자기 자신이 자기 분포를 만들면 안 된다. */
  readonly excludeAttemptId: bigint | null;
  readonly from: Temporal.Instant;
  readonly before: Temporal.Instant;
  /** `announced`면 위 구간과 X축을 개찰이 아니라 공고 시각에 건다. */
  readonly dateBasis: "opened" | "announced";
  readonly floorRateMilli: bigint;
  readonly awardMethodCodeValueId: bigint;
  /** 양끝 포함. null 경계는 그쪽 제한 없음이며 `0~0`은 전체와 다른 조건이다. */
  readonly listCountMin: number | null;
  readonly listCountMax: number | null;
  readonly itemFilter: AnalysisItemFilter;
  readonly comparisonScope: AnalysisComparisonScope;
  /**
   * 값 축이다. 축은 모집단도 바꾼다 — 기초금액 축은 그 값이 없는 회차를 뺀다. 행마다 값 이름이 사정률로 박힌 시간축·이력은 늘
   * `assessment`를 보낸다.
   */
  readonly rateBasis: AnalysisRateBasis;
  /** 기초금액 범위다(양끝 포함, 셈은 참가제한지역 낙찰 점과 같은 `baseAmountRange`). null이면 걸지 않는다. 두 집단에 같게 걸린다. */
  readonly baseAmountRange: BaseAmountRange | null;
  /**
   * 같은 그림에 겹쳐 찍을 다른 기관이다. 코호트 조건에 들어 있지만 **모집단을 좁히지 않는다** — 이
   * 값이 바뀌어도 기관 점과 비교 구름의 수는 그대로다(PDR-0007).
   */
  readonly overlayOrganizationIds: readonly bigint[];
}

/**
 * 시간축 조회다. 코호트 조건 위에 **use case가 정한 눈금과 상한**을 더한다. 조건 사전 조회가 이것을
 * 쓰지 않는 이유는 칸을 접지도 점을 자르지도 않기 때문이다 — 쓰지 않는 값을 함께 들고 다니면 어느
 * 것이 이 질의를 실제로 바꾸는지 읽는 사람이 알 수 없다.
 */
export interface AnalysisTimeSeriesQuery extends AnalysisCohortQuery {
  readonly timeResolution: "day" | "week" | "month";
  readonly rateBinWidthMilli: bigint;
  /** 이 수를 넘으면 기관 점을 자르고 잘렸다고 말한다. 자른 사실을 숨기고 그리지 않는다. */
  readonly targetPointLimit: number;
  /** 비교군이 이 수 이하일 때만 실제 점으로 온다. 넘으면 밀도다. */
  readonly comparisonPointLimit: number;
}

/** 실제 낙찰점 하나다. **회차 하나가 관측 하나**이며 명단 행 수만큼 복제하지 않는다(PDR-0006). */
export interface AnalysisPointRecord {
  readonly attemptId: bigint;
  readonly revisionId: bigint;
  readonly plottedAt: Temporal.Instant;
  readonly assessmentRateMilli: bigint;
}

/**
 * 비교군 밀도 칸 하나다. 시간 구간과 사정률 구간이 만나는 자리의 관측 수이며 두 축 모두 반개구간이다.
 * 왼쪽 끝만 싣는 이유는 폭이 요청 전체에서 상수이고, 폭을 칸마다 실으면 서로 다른 폭이 섞일 수 있는
 * 것처럼 읽히기 때문이다.
 */
export interface AnalysisDensityCellRecord {
  readonly fromAt: Temporal.Instant;
  readonly rateFromMilli: bigint;
  readonly count: number;
}

/** 겹쳐 찍은 기관 하나다. 이름은 관측이라 없을 수 있고, 없다고 묶음을 빼면 고른 기관이 사라진다. */
export interface AnalysisOverlaySeriesRecord {
  readonly organizationId: bigint;
  readonly name: string | null;
  readonly points: readonly AnalysisPointRecord[];
  readonly truncated: boolean;
}

export type AnalysisComparisonSeriesRecord =
  | { readonly kind: "points"; readonly points: readonly AnalysisPointRecord[] }
  | { readonly kind: "density"; readonly cells: readonly AnalysisDensityCellRecord[] };

/** 요청 기간의 한 달이다. 두 집단의 분모가 다르므로 보유율도 집단마다 따로 판정한다(PDR-0003). */
export interface AnalysisMonthCoverage {
  readonly month: KstMonth;
  readonly target: MartCoverage;
  readonly comparison: MartCoverage;
}

/**
 * 한 달에 발행 원장이 적고 뺀 공고 수다(ADR 0061 결정 6). 보유율 판정과 섞지 않고 따로 든다. 지역·기관 축이
 * 없는 전국 수이며, 제외가 없는 달은 읽히지 않는다(use case가 0건으로 번역한다).
 */
export interface AnalysisMonthExclusions {
  readonly month: KstMonth;
  readonly excludedAuctionCount: number;
  readonly unresolvedAuctionCount: number;
}

/**
 * 한 번의 조회가 돌려주는 것 전부다. **두 집단을 한 읽기에서 낸다** — 따로 읽으면 같은 조건인데 서로
 * 다른 build를 볼 수 있고, 교집합 수는 두 집단을 동시에 봐야 셀 수 있다(PDR-0006).
 *
 * `targetTotal`·`comparisonTotal`은 상한에 걸리기 전의 전체 관측 수다. 화면이 "몇 개 중 몇 개를 그렸는지"를
 * 말하려면 잘린 뒤의 수가 아니라 이 수가 필요하다(AGENTS 3·7). 밀도 칸의 합이 `comparisonTotal`과 같아야
 * 하며, 다르면 표본을 뽑아 놓고 전체인 척한 것이다(EAT-216 acceptance 1).
 *
 * `overlapCount`는 두 집단에 함께 드는 관측 수다. 비교군에는 그 기관의 관측도 들어 있으므로 두 표본을
 * 단순히 더하면 그만큼 겹친다.
 */
export interface AnalysisTimeSeriesReading {
  readonly targetPoints: readonly AnalysisPointRecord[];
  readonly targetTotal: number;
  readonly comparison: AnalysisComparisonSeriesRecord;
  /** 밀도 칸이 상한에 걸려 기간 뒤쪽이 빠졌다는 사실이다. 이때만 칸 합이 전체 수보다 작다. */
  readonly comparisonTruncated: boolean;
  readonly comparisonTotal: number;
  readonly overlapCount: number;
  /** 고른 순서가 아니라 요청한 순서로 온다. 화면의 번호 배지가 요청과 같은 순서를 써야 한다. */
  readonly overlays: readonly AnalysisOverlaySeriesRecord[];
  readonly coverage: readonly AnalysisMonthCoverage[];
  readonly exclusions: readonly AnalysisMonthExclusions[];
  readonly lineage: MartBuildLineage | null;
  /**
   * 이 build가 읽은 봉인 입력의 기준 시각(`mart.build.as_of`)이다. 계보와 함께 오지만 공유 계보 record에
   * 넣지 않는 이유는, 스냅샷을 발급하는 조회가 이것 하나뿐인데 그 열을 공유 record에 더하면 mart를 읽는
   * 모든 어댑터와 그 테스트가 쓰지도 않는 값을 같이 들고 다니게 되기 때문이다. 계보가 null이면 이것도 null이다.
   */
  readonly sourceCutoffAt: Temporal.Instant | null;
}

/**
 * 기관의 존재 확인과 자료 읽기를 나눈다. "그 기관이 없다"와 "그 기관에 조건에 맞는 관측이 없다"는
 * 사용자가 할 일이 다르고, 앞은 404이며 뒤는 표본 0의 정상 응답이다(AGENTS 3, ADR 0011).
 */
export interface AnalysisTimeSeriesReader {
  organizationExists(organizationId: bigint): Promise<boolean>;
  /**
   * 그 코드값이 **그 체계 안에** 있는지까지 본다. id만 확인하면 시군구 코드값을 시도로 받은 요청이
   * 통과하고, 그 답은 조건에 맞는 관측이 없는 것처럼 보인다 — 실제로는 축을 잘못 물은 것이다(AGENTS 6).
   */
  regionExists(scheme: AnalysisRegionScheme, codeValueId: bigint): Promise<boolean>;
  readTimeSeries(query: AnalysisTimeSeriesQuery): Promise<AnalysisTimeSeriesReading>;
}
