/**
 * @module 책임: 분석 조회들(시간축·조건 선택지·이력·분포·달마다 값)이 함께 받는 조건 입력과, 그것을 코호트 질의(반열림 시각 구간·milli 하한율)로
 * 옮기는 한 규칙을 소유한다 — 조건 하나를 더할 때 조회마다 따로 옮기다 한 곳을 빠뜨리면 두 그림이 다른 코호트를 센다.
 */
import type { BidRate } from "@eatbid/domain";

import type {
  AnalysisCohortQuery,
  AnalysisComparisonScope,
  AnalysisItemFilter,
  AnalysisRateBasis,
} from "../../application/analysis-time-series-reader";
import { rateTextMilli } from "../../application/distribution-statistics";
import { kstDayAfter, kstDayStart, type KstDate } from "../../domain/kst-day";
import type { OrganizationId } from "../../domain/organization-id";
import type { BaseAmountRange } from "../../shared/base-amount-near/application/base-amount-range";

/** 양끝 포함 KST 달력일 기간이다. 시각으로 바꾸는 자리는 `analysisCohortOf` 하나다. */
export interface AnalysisPeriodInput {
  readonly from: KstDate;
  readonly to: KstDate;
}

/** 다섯 조회가 같게 받는 조건이다. 조회마다 자기 몫(겹쳐 찍을 기관·집단·값 축·요약)만 더한다. */
export interface AnalysisConditionInput {
  readonly targetOrganizationId: OrganizationId;
  readonly excludeAttemptId: bigint | null;
  readonly period: AnalysisPeriodInput;
  readonly dateBasis: "opened" | "announced";
  readonly comparisonScope: AnalysisComparisonScope;
  readonly floorRate: BidRate;
  readonly awardMethodCodeValueId: bigint;
  readonly listCountMin: number | null;
  readonly listCountMax: number | null;
  readonly itemFilter: AnalysisItemFilter;
  /** 기초금액 비슷한 공고 범위다. 요청이 기준 기초금액을 보냈을 때만 있다. */
  readonly baseAmountRange: BaseAmountRange | null;
}

/**
 * 조건을 코호트 질의로 옮긴다. 달력일을 반열림 시각 구간으로 바꾸는 일을 여기서만 한다 — 조회가 날짜를 다시 해석하면 같은 요청이 두 경계를
 * 갖는다. 값 축과 겹쳐 찍을 기관은 조회가 정한다: 값 이름이 사정률인 시간축·이력은 `assessment`, 표시 축을 쓰지 않는 조회는 빈 목록이다.
 */
export function analysisCohortOf(
  condition: AnalysisConditionInput,
  view: { readonly rateBasis: AnalysisRateBasis; readonly overlayOrganizationIds: readonly bigint[] },
): AnalysisCohortQuery {
  return {
    targetOrganizationId: condition.targetOrganizationId,
    excludeAttemptId: condition.excludeAttemptId,
    from: kstDayStart(condition.period.from),
    before: kstDayAfter(condition.period.to),
    dateBasis: condition.dateBasis,
    floorRateMilli: rateTextMilli(condition.floorRate),
    awardMethodCodeValueId: condition.awardMethodCodeValueId,
    listCountMin: condition.listCountMin,
    listCountMax: condition.listCountMax,
    itemFilter: condition.itemFilter,
    comparisonScope: condition.comparisonScope,
    baseAmountRange: condition.baseAmountRange,
    rateBasis: view.rateBasis,
    overlayOrganizationIds: view.overlayOrganizationIds,
  };
}
