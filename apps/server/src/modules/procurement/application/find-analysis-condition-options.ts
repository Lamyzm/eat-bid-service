/**
 * @module 책임: 분석 조건 막대가 고를 수 있는 지역·기관·품목과 건수, 그리고 물으면 하한율·참여 업체 수·기초금액 선택지 건수를 한 번의 읽기로
 * 조립한다. 선택지(하한율·명단 구간)와 기초금액 기준의 대체 규칙이 여기 있다.
 *
 * 시간축과 나눈 이유는 답이 바뀌는 시점이 다르기 때문이다. 조건 사전은 시도를 펼치거나 기관 이름을
 * 적을 때마다 다시 필요하고, 그림은 조건이 확정될 때만 다시 필요하다. 한 조회로 묶으면 목록을 펼칠
 * 때마다 23만 회차를 다시 접게 된다.
 */
import { Effect } from "effect";
import { ProcurementDependencyUnavailable } from "./failures";
import { OrganizationNotFound } from "./organization-not-found";
import type {
  AnalysisConditionOptionsReader,
  AnalysisConditionOptionsReading,
} from "./analysis-condition-options-reader";
import type {
  AnalysisRateBasis,
  AnalysisTimeSeriesReader,
} from "./analysis-time-series-reader";
import { analysisCohortOf, type AnalysisConditionInput } from "../analysis/application/analysis-condition";
import { assertAnalysisAxesExist, type AnalysisRegionNotFound } from "./analysis-axes";
import type { BaseAmountRange } from "../shared/base-amount-near/application/base-amount-range";

/** 조건 사전 요청이다. 코호트 조건은 시간축과 같고 화면이 지금 펼친 자리만 두 값으로 더 말한다. */
export interface FindAnalysisConditionOptionsInput extends AnalysisConditionInput {
  /** 건수만 내므로 값 축을 받는다. 기초금액 축 분포 옆의 건수가 같은 모집단을 세게 한다. */
  readonly rateBasis: AnalysisRateBasis;
  /** 이 시도의 시군구를 함께 달라는 요청이다. null이면 시군구를 세지 않는다. */
  readonly sido: bigint | null;
  readonly organizationQuery: string | null;
  /**
   * 하한율·참여 업체 수·기초금액 선택지마다 건수를 함께 센다(#1245). null이면 세지 않는다. `baseAmountReferenceRange`는 기초금액 선택지의 기준
   * 범위(거름 아님)이고, 없으면 거름으로 건 기초금액 범위를 기준으로 쓴다.
   */
  readonly axisCounts: { readonly baseAmountReferenceRange: BaseAmountRange | null } | null;
}

export interface AnalysisConditionOptionsResult {
  readonly input: FindAnalysisConditionOptionsInput;
  readonly reading: AnalysisConditionOptionsReading;
}

/**
 * 기관 목록 상한이다. 화면이 여섯을 고르게 하므로 목록은 고를 것을 찾을 만큼만 있으면 되고, 넘으면
 * 잘렸다고 말해 검색어를 더 적게 한다. 무한 목록을 내려보내면 전국 기관 수만 명이 브라우저로 간다.
 */
const ORGANIZATION_LIMIT = 50;

/**
 * 하한율 칩의 선택지다(공고 상세 시안의 `90%`·`88%`). 넣을 공고의 목록 하한율과 숫자가 같지만 이 칩의 약속이라 따로 둔다 — 넣을 공고가 하한율을
 * 더해도 분석 칩이 말없이 늘지 않는다.
 */
const FLOOR_RATE_OPTIONS_MILLI: readonly bigint[] = [90_000n, 88_000n];

/**
 * 참여 업체 수 칩의 구간이다(공고 상세 시안의 `30곳 미만`·`30~59곳`·`60곳 이상`, 양끝 포함). 서버가 경계를 응답에 실으므로 화면은 숫자를 다시
 * 선언하지 않는다.
 */
const LIST_COUNT_BANDS: readonly { readonly min: number; readonly max: number | null }[] = [
  { min: 0, max: 29 },
  { min: 30, max: 59 },
  { min: 60, max: null },
];

export class FindAnalysisConditionOptions {
  /**
   * 시각을 받지 않는다. 이 답의 출처는 건수를 만든 mart build이고 그 계보가 `computedAt`을 이미 갖는다 —
   * 물은 시각을 함께 실으면 "언제까지의 자료인가"와 "언제 물었는가"가 한 자리에서 섞인다(AGENTS 7).
   */
  constructor(
    private readonly reader: AnalysisConditionOptionsReader,
    private readonly axes: AnalysisTimeSeriesReader,
  ) {}

  execute(input: FindAnalysisConditionOptionsInput): Effect.Effect<
    AnalysisConditionOptionsResult,
    ProcurementDependencyUnavailable | OrganizationNotFound | AnalysisRegionNotFound,
    never
  > {
    // 존재 확인을 먼저 끝내야 "그 축이 없음"과 "조건에 맞는 회차가 없음"이 같은 빈 목록으로 뭉개지지 않는다.
    return assertAnalysisAxesExist(this.axes, input.targetOrganizationId, input.comparisonScope).pipe(
      Effect.flatMap(() => Effect.tryPromise({
        try: () => this.reader.readConditionOptions({
          // 겹쳐 찍을 기관은 표시 축이라 사전의 건수를 바꾸지 않는다. 여기서 빈 목록을 주는 것이
          // "이 조회는 그 축을 보지 않는다"는 뜻이다(PDR-0007).
          ...analysisCohortOf(input, { rateBasis: input.rateBasis, overlayOrganizationIds: [] }),
          sido: input.sido,
          organizationQuery: input.organizationQuery,
          organizationLimit: ORGANIZATION_LIMIT,
          axisCounts: input.axisCounts === null ? null : {
            floorRatesMilli: FLOOR_RATE_OPTIONS_MILLI,
            listCountBands: LIST_COUNT_BANDS,
            nearRange: input.axisCounts.baseAmountReferenceRange ?? input.baseAmountRange,
          },
        }),
        catch: (cause) => new ProcurementDependencyUnavailable(cause),
      })),
      Effect.map((reading) => ({ input, reading })),
    );
  }
}
