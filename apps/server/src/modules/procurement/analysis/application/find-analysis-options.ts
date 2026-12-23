/**
 * @module 책임: 분석 조건 막대의 판 셋(지역·품목·기관) 조회가 기관·지역 축의 존재를 먼저 확인하고 같은 코호트 변환으로 읽게 한다.
 *
 * 판마다 조회를 나눈 이유는 화면이 판 하나를 열 때 그 판의 건수만 필요하기 때문이다. 한 조회로 묶으면 지역 판을 열 때도 품목
 * 다리표를 훑고 기관 목록을 접는다(#1011). 세 조회는 존재 확인과 코호트 변환을 함께 쓰므로 한 자리에 둔다 — 한 조회만 규칙이
 * 바뀌면 같은 조건의 세 판이 서로 다른 모집단을 센다.
 */
import { Effect } from "effect";
import { assertAnalysisAxesExist, type AnalysisRegionNotFound } from "../../application/analysis-axes";
import type {
  AnalysisCohortQuery,
  AnalysisRateBasis,
  AnalysisTimeSeriesReader,
} from "../../application/analysis-time-series-reader";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import type { OrganizationNotFound } from "../../application/organization-not-found";
import type {
  AnalysisItemOptionsReading,
  AnalysisOptionReader,
  AnalysisOrganizationOptionsReading,
  AnalysisRegionOptionsReading,
} from "./analysis-option-reader";
import { analysisCohortOf, type AnalysisConditionInput } from "./analysis-condition";

/** 세 판의 공통 요청이다. 건수만 내므로 값 축을 받아 기초금액 축 분포 옆의 건수가 같은 모집단을 세게 한다. */
export interface FindAnalysisOptionsInput extends AnalysisConditionInput {
  readonly rateBasis: AnalysisRateBasis;
}

export interface FindAnalysisRegionOptionsInput extends FindAnalysisOptionsInput {
  /** 이 시도의 시군구를 함께 달라는 요청이다. null이면 시군구를 세지 않는다. */
  readonly sido: bigint | null;
}

export interface FindAnalysisOrganizationOptionsInput extends FindAnalysisOptionsInput {
  readonly organizationQuery: string | null;
}

type OptionsFailure = ProcurementDependencyUnavailable | OrganizationNotFound | AnalysisRegionNotFound;

/**
 * 기관 목록 상한이다. 화면이 여섯을 고르게 하므로 목록은 고를 것을 찾을 만큼만 있으면 되고, 넘으면 잘렸다고 말해 검색어를 더
 * 적게 한다. 무한 목록을 내려보내면 전국 기관 수만 곳이 브라우저로 간다.
 */
const ORGANIZATION_LIMIT = 50;

/**
 * 존재 확인을 먼저 끝내야 "그 축이 없음"과 "조건에 맞는 회차가 없음"이 같은 빈 목록으로 뭉개지지 않는다. 겹쳐 찍을 기관은 표시
 * 축이라 건수를 바꾸지 않으므로 빈 목록으로 넘긴다 — 그것이 "이 조회는 그 축을 보지 않는다"는 뜻이다(PDR-0007).
 */
function readChecked<Reading>(
  axes: AnalysisTimeSeriesReader,
  input: FindAnalysisOptionsInput,
  read: (cohort: AnalysisCohortQuery) => Promise<Reading>,
): Effect.Effect<Reading, OptionsFailure, never> {
  return assertAnalysisAxesExist(axes, input.targetOrganizationId, input.comparisonScope).pipe(
    Effect.flatMap(() => Effect.tryPromise({
      try: () => read(analysisCohortOf(input, { rateBasis: input.rateBasis, overlayOrganizationIds: [] })),
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    })),
  );
}

/**
 * 세 조회 모두 시각을 받지 않는다. 이 답의 출처는 건수를 만든 mart build이고 그 계보가 `computedAt`을 이미 갖는다 — 물은 시각을
 * 함께 실으면 "언제까지의 자료인가"와 "언제 물었는가"가 한 자리에서 섞인다(AGENTS 7).
 */
export class FindAnalysisRegionOptions {
  constructor(
    private readonly reader: AnalysisOptionReader,
    private readonly axes: AnalysisTimeSeriesReader,
  ) {}

  execute(input: FindAnalysisRegionOptionsInput): Effect.Effect<AnalysisRegionOptionsReading, OptionsFailure, never> {
    return readChecked(this.axes, input, (cohort) => this.reader.readRegionOptions({ ...cohort, sido: input.sido }));
  }
}

export class FindAnalysisItemOptions {
  constructor(
    private readonly reader: AnalysisOptionReader,
    private readonly axes: AnalysisTimeSeriesReader,
  ) {}

  execute(input: FindAnalysisOptionsInput): Effect.Effect<AnalysisItemOptionsReading, OptionsFailure, never> {
    return readChecked(this.axes, input, (cohort) => this.reader.readItemOptions(cohort));
  }
}

export class FindAnalysisOrganizationOptions {
  constructor(
    private readonly reader: AnalysisOptionReader,
    private readonly axes: AnalysisTimeSeriesReader,
  ) {}

  execute(input: FindAnalysisOrganizationOptionsInput): Effect.Effect<AnalysisOrganizationOptionsReading, OptionsFailure, never> {
    return readChecked(this.axes, input, (cohort) => this.reader.readOrganizationOptions({
      ...cohort,
      organizationQuery: input.organizationQuery,
      organizationLimit: ORGANIZATION_LIMIT,
    }));
  }
}
