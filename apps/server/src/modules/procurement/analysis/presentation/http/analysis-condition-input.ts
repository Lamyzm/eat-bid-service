/**
 * @module 책임: 분석 조회들이 함께 받는 조건 query(기관·기간·비교 범위·하한율·명단·품목·기초금액)를 application 조건 입력으로 옮기는 한 규칙을
 * 소유한다 — 시간축·조건 선택지·이력·분포·달마다 값이 같은 변환을 써야 같은 코호트를 말한다.
 */
import type { AnalysisTimeSeriesQuery } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, krw } from "@eatbid/domain";
import { BadRequestException } from "@nestjs/common";
import { baseAmountRange } from "../../../shared/base-amount-near/application/base-amount-range";
import type { FindAnalysisTimeSeriesInput } from "../../../application/find-analysis-time-series";
import { kstDate } from "../../../domain/kst-day";
import { organizationId } from "../../../domain/organization-id";
import { itemFilterOf } from "../../../shared/item-filter/presentation/http/analysis-item-filter";

/** 겹쳐 찍을 기관은 시간축만 쓰는 표시 축이라 조건에서 뺀다. 나머지 조회는 이 조건에 자기 몫(집단·축·요약)만 더한다. */
type AnalysisConditionInput = Omit<FindAnalysisTimeSeriesInput, "overlayOrganizationIds">;

/** `include`의 낱말은 조회마다 다르다(분포에는 `summary`가 있다). 조건이 읽는 낱말은 `item-reading` 하나라 나머지는 문자열로 받아 둔다. */
type AnalysisConditionQuery = Omit<AnalysisTimeSeriesQuery, "overlayOrganizationIds" | "include"> & { readonly include?: readonly string[] };

/**
 * 계약의 `.check()`가 이미 모집단과 지역 축의 짝을 강제했지만 타입은 그 사실을 모른다. 여기서 판별
 * union으로 좁혀야 "지역인데 체계가 없는" 값이 어댑터까지 내려갈 수 없다는 것이 타입으로도 닫힌다.
 */
function comparisonScopeOf(query: AnalysisConditionQuery): AnalysisConditionInput["comparisonScope"] {
  if (query.comparisonScope === "national") return { kind: "national" };
  if (query.comparisonRegionScheme === undefined || query.comparisonRegionCodeValueId === undefined) {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
  return {
    kind: "region",
    scheme: query.comparisonRegionScheme,
    codeValueId: BigInt(query.comparisonRegionCodeValueId),
  };
}

/**
 * 평평한 query 칸을 조건 하나로 접는다. 하한율·기초금액의 scale 불변식은 domain factory가 확인한다 — 계약이 자릿수를 이미 강제했으므로
 * 여기서 실패하면 계약과 도메인이 갈라진 것이고, 부르는 쪽이 400으로 닫는다. 기초금액 범위(0.5배~2배)는 참가제한지역 낙찰 점과 같은
 * 함수로 셈한다.
 */
export function analysisConditionInputOf(query: AnalysisConditionQuery): AnalysisConditionInput {
  return {
    targetOrganizationId: organizationId(BigInt(query.organizationId)),
    excludeAttemptId: query.excludeAttemptId === undefined ? null : BigInt(query.excludeAttemptId),
    period: { from: kstDate(query.from), to: kstDate(query.to) },
    dateBasis: query.dateBasis,
    comparisonScope: comparisonScopeOf(query),
    floorRate: bidRate(canonicalDecimal(query.floorRate, 3)),
    awardMethodCodeValueId: BigInt(query.awardMethodCodeValueId),
    listCountMin: query.listCountMin ?? null,
    listCountMax: query.listCountMax ?? null,
    itemFilter: itemFilterOf(query),
    baseAmountRange: query.baseAmountNear === undefined ? null : baseAmountRange(krw(canonicalDecimal(query.baseAmountNear, 2))),
  };
}
