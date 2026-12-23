/**
 * @module 책임: 분석 조회들(시간축·이력·분포·달마다 값·조건 사전)이 함께 거는 회차 요약 코호트 술어 — 날짜 기준 열, 값 축 열, 기본 술어와 풀 수 있는
 * 축, 하한율·명단·기초금액 조건 조각, 기관·비교 집단 술어 — 를 소유한다.
 *
 * 술어를 한 곳에 두는 이유는 같은 조건을 여러 질의가 함께 걸기 때문이다. 어느 한 질의만 조건이 어긋나면 화면은 "밀도 합과 표본 수가 다르다",
 * "분포의 N건과 달마다 건수의 합이 다르다"는 형태로만 그 사실을 보게 되고 원인을 알 수 없다.
 */
import { sql, type SQL } from "drizzle-orm";
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";

import type {
  AnalysisAxisRate,
  AnalysisCohortQuery,
  AnalysisRateBasis,
} from "../../../application/analysis-time-series-reader";
import { rateMilliText } from "../../../application/distribution-statistics";
import { activeMartBuildId, ORG_ROUND_SUMMARY } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { baseRelativeBidRateValue, observedBidRateValue } from "../../../infrastructure/drizzle/postgres-row-values";
import type { BaseAmountRange } from "../../../shared/base-amount-near/application/base-amount-range";
import { baseAmountWithin } from "../../../shared/base-amount-near/infrastructure/drizzle/base-amount-range-sql";
import { itemPredicate } from "../../../shared/item-filter/infrastructure/drizzle/item-predicate-sql";

const ACTIVE_BUILD = activeMartBuildId(ORG_ROUND_SUMMARY);

/** X축이 쓰는 시각 열이다. 기간도 축도 같은 열을 써야 점이 자기 구간 밖에 서지 않는다. */
export function dateColumn(dateBasis: "opened" | "announced"): SQL {
  return dateBasis === "opened" ? sql`summary.opened_at` : sql`summary.announced_at`;
}

/**
 * 값 축의 열이다. 분포의 칸과 달마다 요약이 이 열을 센다. 사정률 축의 시간축·이력은 이 함수를 거치지 않고 사정률 열을 직접
 * 읽는다 — 그 응답은 값 이름이 사정률로 박혀 있어 축을 바꿀 수 없다.
 */
export function analysisRateValue(basis: AnalysisRateBasis): SQL {
  return basis === "base" ? sql`summary.awarded_bid_rate` : sql`summary.awarded_assessment_rate`;
}

/** 값 축의 소수 자릿수다. 평균처럼 관측이 아닌 값을 그 축의 자릿수로 반올림할 때 쓴다(열의 scale과 같다). */
export function analysisRateScale(basis: AnalysisRateBasis): number {
  return basis === "base" ? 4 : 3;
}

/** 축 열에서 읽은 십진 문자열을 그 축의 값으로 옮긴다. 자릿수가 열과 다르면 어댑터 경계에서 실패한다. */
export function analysisAxisRateOf(basis: AnalysisRateBasis, value: string | null): AnalysisAxisRate | null {
  if (basis === "base") {
    const rate = baseRelativeBidRateValue(value);
    return rate === null ? null : { basis, rate };
  }
  const rate = observedBidRateValue(value);
  return rate === null ? null : { basis, rate };
}

/**
 * 두 집단에 똑같이 걸리는 조건이다.
 *
 * 격리된 회차와 낙찰 관측이 없는 회차를 먼저 빼는 이유는 이것이 분석의 모집단 정의이기 때문이다.
 * 격리 행을 남기면 업무적으로 불가능하다고 판정한 판이 분포를 만들고(EAT-199), 낙찰 관측이 없는 행은
 * 셀 값 자체가 없다. 그 둘을 뺀 모양이 `org_round_summary_analysis_cohort_idx`의 부분 인덱스와 같다.
 *
 * 명단 범위를 걸면 `list_count`가 null인 회차는 빠진다. 명단 크기를 모르는 판을 "범위 안"으로 세면
 * 미확인을 관측으로 바꾸는 것이다(AGENTS 3).
 */
export function analysisBasePredicate(
  query: AnalysisCohortQuery,
  build: SQL = ACTIVE_BUILD,
  released: ReadonlySet<AnalysisReleasableAxis> = NO_RELEASE,
): SQL {
  const date = dateColumn(query.dateBasis);
  const parts: SQL[] = [
    // 기본은 그 순간의 활성 build다. 여러 페이지로 나눠 읽는 이력은 첫 페이지의 build를 받아 고정한다.
    sql`summary.build_id = ${build}`,
    sql`and summary.quarantine_reason is null`,
    sql`and summary.awarded_assessment_rate is not null`,
    sql`and summary.award_method_code_value_id = ${query.awardMethodCodeValueId}::bigint`,
    sql`and ${date} >= ${query.from.toString()}::timestamptz`,
    sql`and ${date} < ${query.before.toString()}::timestamptz`,
  ];
  if (!released.has("floor-rate")) parts.push(sql`and ${analysisFloorRateCondition(query.floorRateMilli)}`);
  // 기초금액 축은 사정률이 있는 회차 가운데 예정가격을 아는 회차다. 사정률 술어를 그대로 두는 이유는 분석 코호트 부분 인덱스가
  // 그 술어로 만들어졌기 때문이다 — 빼면 planner가 인덱스를 못 쓰고 요약 표를 훑는다.
  if (query.rateBasis === "base") parts.push(sql`and summary.awarded_bid_rate is not null`);
  if (!released.has("base-amount") && query.baseAmountRange !== null) {
    parts.push(sql`and ${analysisBaseAmountCondition(query.baseAmountRange)}`);
  }
  if (!released.has("list-count") && (query.listCountMin !== null || query.listCountMax !== null)) {
    parts.push(sql`and ${analysisListCountCondition(query.listCountMin, query.listCountMax)}`);
  }
  // 지금 보고 있는 회차는 두 집단 모두에서 뺀다. 자기 자신이 자기 분포를 만들면 안 된다(PDR-0006).
  if (query.excludeAttemptId !== null) {
    parts.push(sql`and summary.auction_attempt_id <> ${query.excludeAttemptId}::bigint`);
  }
  const item = itemPredicate(query.itemFilter);
  if (item !== null) parts.push(item);
  return sql.join(parts, sql` `);
}

/**
 * 조건 사전이 "그 축 하나만 푼 집합"을 세려고 기본 술어에서 뺄 수 있는 축이다. 푼 축의 조건은 건수 쪽에서 선택지마다 다시 건다 — 술어를 두 벌로
 * 쓰지 않도록 아래 조건 조각을 함께 쓴다.
 */
export type AnalysisReleasableAxis = "floor-rate" | "list-count" | "base-amount";
const NO_RELEASE: ReadonlySet<AnalysisReleasableAxis> = new Set();

/** 하한율 조건이다. 하한율은 소수 셋째 자리 관측이라 milli 정수에서 만든 같은 자릿수로 견준다. */
export function analysisFloorRateCondition(floorRateMilli: bigint): SQL {
  return sql`summary.floor_rate = ${rateMilliText(floorRateMilli)}::numeric`;
}

/**
 * 명단 범위 조건이다(양끝 포함, null 경계는 그쪽 제한 없음). 범위를 걸면 `list_count`가 null인 회차는 빠진다 — 명단 크기를 모르는 판을 "범위 안"으로
 * 세면 미확인을 관측으로 바꾸는 것이다(AGENTS 3). 둘 다 null이면 조건이 없다.
 */
export function analysisListCountCondition(min: number | null, max: number | null): SQL {
  if (min === null && max === null) return sql`true`;
  const parts: SQL[] = [];
  if (min !== null) parts.push(sql`summary.list_count >= ${min}`);
  if (max !== null) parts.push(sql`summary.list_count <= ${max}`);
  return sql.join(parts, sql` and `);
}

/** 기초금액 조건이다. 양끝 포함이며 범위를 셈한 함수가 참가제한지역 낙찰 점과 같아 두 판이 같은 공고를 센다. null이면 조건이 없다. */
export function analysisBaseAmountCondition(range: BaseAmountRange | null): SQL {
  return range === null ? sql`true` : baseAmountWithin(sql`summary.base_amount`, range);
}

/** 기관 쪽에만 걸리는 조건이다. 품목은 이제 두 집단 공통이라 기본 술어가 갖는다(PDR-0007). */
export function analysisTargetPredicate(query: AnalysisCohortQuery): SQL {
  return sql`and summary.organization_id = ${query.targetOrganizationId}::bigint`;
}

/**
 * 비교 모집단을 좁히는 조건이다. 전국은 좁히지 않으므로 빈 조각이다.
 *
 * 지역은 **체계가 열을 고른다.** 시도와 시군구가 서로 다른 code scheme이라 mart도 두 열이며, 코드값
 * id만 보고 두 열을 함께 훑으면 같은 숫자가 두 체계의 구역으로 읽힌다(AGENTS 6, ADR 0035). 번역되지
 * 않아 null인 행은 그 지역 모집단에 들지 않는다 — 매핑 없음은 행의 부재다(ADR 0035 결정 6).
 */
export function analysisComparisonPredicate(query: AnalysisCohortQuery): SQL {
  const scope = query.comparisonScope;
  if (scope.kind === "national") return sql``;
  const column = scope.scheme === CODE_SCHEME_NAMES.auctionLocationSido
    ? sql`summary.region_sido_code_value_id`
    : sql`summary.region_sigungu_code_value_id`;
  return sql`and ${column} = ${scope.codeValueId}::bigint`;
}
