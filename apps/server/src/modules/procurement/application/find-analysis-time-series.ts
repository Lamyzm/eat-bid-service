/**
 * @module 책임: 분석 시간축 조회의 눈금 정책·달력 경계 번역·달별 보유율 접기와 스냅샷 발급을 소유한다.
 *
 * 조회는 "무엇을 세는가"를 알고 이 use case는 "어떤 눈금으로 셀 것인가"를 정한다. 눈금을 조회가 정하면
 * 같은 질문이 어댑터마다 다른 칸을 내고, 화면이 정하면 창 크기가 코호트를 바꾼다(EAT-216 범위).
 */
import type { MartCoverage } from "@eatbid/contracts";
import type { BidRate, Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";
import { assertAnalysisAxesExist, type AnalysisRegionNotFound } from "./analysis-axes";
import { rateTextMilli } from "./distribution-statistics";
import { ProcurementDependencyUnavailable } from "./failures";
import { OrganizationNotFound } from "./organization-not-found";
import type { MartBuildLineage } from "./mart-build-lineage";
import type {
  AnalysisBaseAmountRange,
  AnalysisComparisonScope,
  AnalysisComparisonSeriesRecord,
  AnalysisItemFilter,
  AnalysisOverlaySeriesRecord,
  AnalysisMonthCoverage,
  AnalysisMonthExclusions,
  AnalysisPointRecord,
  AnalysisTimeSeriesReader,
  AnalysisTimeSeriesReading,
} from "./analysis-time-series-reader";
import { kstDate, kstDayAfter, kstDayStart, type KstDate } from "../domain/kst-day";
import {
  kstMonthFirstDayText,
  kstMonthLastDayText,
  kstMonthOf,
  kstMonthsBetween,
  type KstMonth,
} from "../domain/kst-month";
import type { OrganizationId } from "../domain/organization-id";

/**
 * 시간 눈금의 경계다. 하루 눈금을 넓은 기간까지 끌고 가면 칸 수가 기간에 비례해 늘고, 달 눈금을 좁은
 * 기간에 쓰면 두세 칸짜리 그림이 된다. 4개월과 2년은 화면의 기간 칩(1·3·6개월·1·3·5년)이 어느 쪽으로도
 * 한 눈금 안에 들어오게 고른 값이다.
 */
const DAY_RESOLUTION_MAX_DAYS = 120;
const WEEK_RESOLUTION_MAX_DAYS = 800;

/**
 * 사정률 칸의 폭이다. 0.1%p인 이유는 이 축에서 사람이 구별해서 판단하는 최소 단위가 그 자리이기
 * 때문이다. 더 잘게 쪼개면 칸 대부분이 1건짜리라 밀도가 아니라 점이 되고, 1%p로 넓히면 낙찰선 근처의
 * 모양이 한 칸에 뭉개진다. 실제로 적용한 폭은 응답의 축이 말하므로 화면이 이 상수를 다시 알 필요는 없다.
 */
const RATE_BIN_WIDTH_MILLI = 100n;

/** 기관 점 상한이다. EAT-216이 초기 가설로 적은 5천을 그대로 쓰고 넘으면 잘렸다고 말한다. */
const TARGET_POINT_LIMIT = 5_000;

/**
 * 비교군이 이 수 이하일 때 실제 위치의 관측으로 온다. 넘으면 밀도 칸으로 묶는다.
 *
 * 처음에는 2천이었다. 점을 눌러 회차로 건너가는 것이 좁은 범위에서만 뜻이 있다는 이유였지만, 칸의 가운데에
 * 찍은 점이 바둑판처럼 서서 실제 위치를 말하지 못했다(2026-09-28 사용자 보고, EAT-287). 비교 점은 누르는
 * 대상이 아니므로 식별자 없는 `[시각, 사정률]` 쌍으로 보내고, 그만큼 상한을 계약 배열 상한(65,536) 안에서
 * 올린다. 5만인 근거는 운영 실측(서울·1년·하한 90이 약 1만 1천 건)의 네 배 남짓이며 응답 크기는 EAT-287에 적는다.
 */
const COMPARISON_POINT_LIMIT = 50_000;

/** 스냅샷의 유효 기간이다. 하루인 이유는 수집이 하루 주기라 그보다 오래 고정하면 새 관측을 못 본다. */
const SNAPSHOT_TTL_HOURS = 24;

/** 관측의 정의에 붙인 판이다. "낙찰 판정 행의 사정률을 회차당 하나 센다"가 바뀌면 이 값이 바뀐다. */
export const OBSERVATION_POLICY_VERSION = "awarded-attempt-v1";

// 존재하지 않는 비교 지역의 실패는 세 분석 조회가 함께 쓴다. 기존 import 경로를 지키려 여기서 다시 내보낸다.
export { AnalysisRegionNotFound } from "./analysis-axes";

export interface AnalysisPeriodInput {
  readonly from: KstDate;
  readonly to: KstDate;
}

export interface FindAnalysisTimeSeriesInput {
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
  readonly overlayOrganizationIds: readonly bigint[];
  /** 기초금액 비슷한 공고 범위다. 요청이 기준 기초금액을 보냈을 때만 있고 응답이 그대로 되돌린다. */
  readonly baseAmountRange: AnalysisBaseAmountRange | null;
}

/** 서버가 실제로 적용한 눈금이다. 요청이 준 희망값이 아니라 상한까지 반영한 결과다. */
export interface AnalysisAxisResult {
  readonly timeResolution: "day" | "week" | "month";
  /** 비교군이 점으로 오면 칸이 없으므로 null이다. */
  readonly rateBinWidthMilli: bigint | null;
}

/**
 * 발급한 스냅샷이다. `sourceCutoffAt`은 build가 읽은 봉인 입력의 기준 시각이고 `issuedAt`은 이 답을
 * 만든 시각이라 둘은 다르다. 앞을 뒤로 대신하면 "언제까지의 자료인가"가 "언제 물었는가"로 바뀐다.
 */
export interface AnalysisSnapshotResult {
  readonly sourceCutoffAt: Temporal.Instant;
  readonly issuedAt: Temporal.Instant;
  readonly expiresAt: Temporal.Instant;
  readonly observationPolicyVersion: string;
  readonly lineage: MartBuildLineage;
}

/**
 * 준비된 결과다. 활성 build가 없으면 이 형태가 아니라 `unavailable`이며, 표본 수를 0으로 채우지 않는다
 * — 관측된 0건과 미발행은 사용자가 할 일이 다르다(AGENTS 3).
 */
export interface AnalysisTimeSeriesReady {
  readonly state: "ready";
  readonly input: FindAnalysisTimeSeriesInput;
  readonly axis: AnalysisAxisResult;
  readonly snapshot: AnalysisSnapshotResult;
  readonly targetPoints: readonly AnalysisPointRecord[];
  readonly targetTotal: number;
  readonly targetTruncated: boolean;
  readonly comparison: AnalysisComparisonSeriesRecord;
  readonly comparisonTruncated: boolean;
  readonly comparisonTotal: number;
  readonly overlapCount: number;
  readonly overlays: readonly AnalysisOverlaySeriesRecord[];
  readonly coverage: readonly AnalysisCoverageSegment[];
}

export interface AnalysisTimeSeriesUnavailable {
  readonly state: "unavailable";
  readonly input: FindAnalysisTimeSeriesInput;
  readonly reason: "snapshot-unavailable";
}

export type AnalysisTimeSeriesResult = AnalysisTimeSeriesReady | AnalysisTimeSeriesUnavailable;

const MILLISECONDS_PER_DAY = 86_400_000;

/**
 * 양끝을 포함한 달력일 수다. 시각 차를 하루로 나누는 이유는 KST에 일광 절약이 없어 하루가 언제나
 * 24시간이기 때문이다. 이 가정이 깨지는 시간대였다면 날짜 산술로 세야 한다.
 */
function periodDays(from: Temporal.Instant, before: Temporal.Instant): number {
  return Math.round((before.epochMilliseconds - from.epochMilliseconds) / MILLISECONDS_PER_DAY);
}

export function timeResolutionOf(days: number): "day" | "week" | "month" {
  if (days <= DAY_RESOLUTION_MAX_DAYS) return "day";
  if (days <= WEEK_RESOLUTION_MAX_DAYS) return "week";
  return "month";
}

/** 요청 기간을 빈틈없이 덮는 한 조각이다. 양끝 포함이며 조각들이 겹치지도 벌어지지도 않는다. */
export interface AnalysisCoverageSegment {
  readonly from: KstDate;
  readonly to: KstDate;
  readonly target: MartCoverage;
  readonly comparison: MartCoverage;
  /** 그 달 전체의 제외 공고 수다. 조각이 요청 기간으로 잘려도 수는 달 단위다(ADR 0061 결정 6). */
  readonly exclusions: {
    readonly excludedAuctionCount: number;
    readonly unresolvedAuctionCount: number;
  };
}

/**
 * 달을 자리로 삼되 **양끝은 요청 기간으로 잘라 낸다.** 조각들이 `period.from`에서 시작해 `period.to`에서
 * 끝나며 이어 붙어야 한다는 것이 계약의 규칙이다 — 달을 통째로 실으면 7월 15일부터 물었는데 7월 1일부터
 * 답한 것이 되고, 그 조각은 사용자가 묻지 않은 구간의 수집 상태다.
 *
 * 행이 없는 달을 빼지 않는 이유는 "그 달은 조건에 맞는 판이 없었다"와 "그 달은 아직 수집되지 않았다"를
 * 화면이 구별해야 하기 때문이다. 행이 없는 달의 보유율은 `none`이다(PDR-0003).
 */
export function coverageSegments(
  period: AnalysisPeriodInput,
  months: readonly KstMonth[],
  read: readonly AnalysisMonthCoverage[],
  exclusions: readonly AnalysisMonthExclusions[],
): readonly AnalysisCoverageSegment[] {
  const byMonth = new Map(read.map((entry) => [entry.month, entry] as const));
  // 제외 행이 없는 달은 원장에 그 달의 제외가 없다는 뜻이라 0건이다. 보유율의 "행 없음 = none"과 번역이 다른
  // 이유는, 제외 표는 build가 원장 전체를 읽어 제외가 있는 달만 적기 때문이다.
  const excludedByMonth = new Map(exclusions.map((entry) => [entry.month, entry] as const));
  const missing: MartCoverage = "none";
  return months.map((month, index) => {
    const entry = byMonth.get(month);
    return {
      from: index === 0 ? period.from : kstDate(kstMonthFirstDayText(month)),
      to: index === months.length - 1 ? period.to : kstDate(kstMonthLastDayText(month)),
      target: entry?.target ?? missing,
      comparison: entry?.comparison ?? missing,
      exclusions: {
        excludedAuctionCount: excludedByMonth.get(month)?.excludedAuctionCount ?? 0,
        unresolvedAuctionCount: excludedByMonth.get(month)?.unresolvedAuctionCount ?? 0,
      },
    };
  });
}

export class FindAnalysisTimeSeries {
  constructor(private readonly reader: AnalysisTimeSeriesReader, private readonly clock: Clock) {}

  execute(input: FindAnalysisTimeSeriesInput): Effect.Effect<
    AnalysisTimeSeriesResult,
    ProcurementDependencyUnavailable | OrganizationNotFound | AnalysisRegionNotFound,
    never
  > {
    const from = kstDayStart(input.period.from);
    const before = kstDayAfter(input.period.to);
    const timeResolution = timeResolutionOf(periodDays(from, before));
    // 존재 확인을 먼저 끝내야 "그 축이 없음"과 "표본이 아직 없음"이 같은 빈 결과로 뭉개지지 않는다.
    return assertAnalysisAxesExist(this.reader, input.targetOrganizationId, input.comparisonScope).pipe(
      Effect.flatMap(() => Effect.tryPromise({
        try: () => this.reader.readTimeSeries({
          targetOrganizationId: input.targetOrganizationId,
          excludeAttemptId: input.excludeAttemptId,
          from,
          before,
          dateBasis: input.dateBasis,
          floorRateMilli: rateTextMilli(input.floorRate),
          awardMethodCodeValueId: input.awardMethodCodeValueId,
          listCountMin: input.listCountMin,
          listCountMax: input.listCountMax,
          itemFilter: input.itemFilter,
          overlayOrganizationIds: input.overlayOrganizationIds,
          comparisonScope: input.comparisonScope,
          // 점·칸의 값 이름이 사정률이라 시간축은 축을 바꾸지 않는다.
          rateBasis: "assessment",
          baseAmountRange: input.baseAmountRange,
          timeResolution,
          rateBinWidthMilli: RATE_BIN_WIDTH_MILLI,
          targetPointLimit: TARGET_POINT_LIMIT,
          comparisonPointLimit: COMPARISON_POINT_LIMIT,
        }),
        catch: (cause) => new ProcurementDependencyUnavailable(cause),
      })),
      Effect.map((reading) => this.assemble(input, timeResolution, reading)),
    );
  }

  private assemble(
    input: FindAnalysisTimeSeriesInput,
    timeResolution: "day" | "week" | "month",
    reading: AnalysisTimeSeriesReading,
  ): AnalysisTimeSeriesResult {
    // 활성 build가 없으면 계보도 스냅샷도 없다. 오류가 아니라 파생물이 아직 없는 상태다(ADR 0011).
    if (reading.lineage === null || reading.sourceCutoffAt === null) {
      return { state: "unavailable", input, reason: "snapshot-unavailable" };
    }
    const issuedAt = this.clock.now();
    const months = kstMonthsBetween(kstMonthOf(kstDayStart(input.period.from)), kstMonthOf(kstDayStart(input.period.to)));
    return {
      state: "ready",
      input,
      axis: {
        timeResolution,
        rateBinWidthMilli: reading.comparison.kind === "density" ? RATE_BIN_WIDTH_MILLI : null,
      },
      snapshot: {
        sourceCutoffAt: reading.sourceCutoffAt,
        issuedAt,
        expiresAt: issuedAt.add({ hours: SNAPSHOT_TTL_HOURS }),
        observationPolicyVersion: OBSERVATION_POLICY_VERSION,
        lineage: reading.lineage,
      },
      targetPoints: reading.targetPoints,
      targetTotal: reading.targetTotal,
      targetTruncated: reading.targetPoints.length < reading.targetTotal,
      comparison: reading.comparison,
      comparisonTruncated: reading.comparisonTruncated,
      comparisonTotal: reading.comparisonTotal,
      overlapCount: reading.overlapCount,
      overlays: reading.overlays,
      coverage: coverageSegments(input.period, months, reading.coverage, reading.exclusions),
    };
  }
}
