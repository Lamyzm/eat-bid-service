/**
 * @module 책임: 분석 달마다 값의 기간을 KST 달로 펼치고(빈 달과 달 중간의 시작·끝 포함) 두 집단의 달별 요약을 같은 달 줄에 맞춘다.
 *
 * 분포와 같은 조건·같은 값 축을 받는다. 두 조회가 다른 조건을 받으면 "분포의 N건"과 "달마다 건수의 합"이 다른 집합을 센다.
 */
import { Effect } from "effect";
import { assertAnalysisAxesExist, type AnalysisRegionNotFound } from "../../application/analysis-axes";
import type { AnalysisTimeSeriesReader } from "../../application/analysis-time-series-reader";
import { rateTextMilli } from "../../application/distribution-statistics";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import type { FindAnalysisDistributionInput } from "../../application/find-analysis-distribution";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import type { OrganizationNotFound } from "../../application/organization-not-found";
import { kstDate, kstDayAfter, kstDayStart, type KstDate } from "../../domain/kst-day";
import {
  kstMonthFirstDayText,
  kstMonthLastDayText,
  kstMonthOf,
  kstMonthsBetween,
  type KstMonth,
} from "../../domain/kst-month";
import type { AnalysisMonthlyReader, AnalysisMonthStatsReading, AnalysisMonthStatsRecord } from "./analysis-monthly-reader";

/** 조건은 분포와 같다. 요약은 달마다 늘 싣으므로 분포의 `summary` 요청만 없다. */
export type FindAnalysisMonthlyInput = Omit<FindAnalysisDistributionInput, "summary">;

export interface AnalysisMonthRecord {
  readonly month: KstMonth;
  /** 그 달 가운데 요청 기간에 든 첫날과 끝날이다(양끝 포함). */
  readonly from: KstDate;
  readonly through: KstDate;
  readonly target: AnalysisMonthStatsRecord;
  readonly comparison: AnalysisMonthStatsRecord;
}

export interface AnalysisMonthlyResult {
  readonly input: FindAnalysisMonthlyInput;
  readonly lineage: MartBuildLineage | null;
  /** 활성 build가 없으면 빈 배열이다. 빈 달 줄을 0건으로 채우면 "낙찰 없는 달"과 "자료 없음"이 같아진다(ADR 0011). */
  readonly months: readonly AnalysisMonthRecord[];
  readonly targetTotal: number;
  readonly comparisonTotal: number;
}

const EMPTY_MONTH: AnalysisMonthStatsRecord = { count: 0, mean: null, p10: null, p25: null, p50: null, p75: null, p90: null };

function statsByMonth(rows: readonly AnalysisMonthStatsReading[]): ReadonlyMap<KstMonth, AnalysisMonthStatsRecord> {
  return new Map(rows.map(({ month, ...stats }) => [month, stats]));
}

function total(rows: readonly AnalysisMonthStatsReading[]): number {
  return rows.reduce((sum, row) => sum + row.count, 0);
}

/** 기간을 달로 펼친다. 첫 달과 끝 달은 기간의 시작·끝 날로 자른다 — 달력일 문자열은 자릿수가 고정이라 문자열 비교가 날짜 순서다. */
function monthsOf(from: KstDate, to: KstDate): readonly { month: KstMonth; from: KstDate; through: KstDate }[] {
  return kstMonthsBetween(kstMonthOf(kstDayStart(from)), kstMonthOf(kstDayStart(to))).map((month) => {
    const first = kstMonthFirstDayText(month);
    const last = kstMonthLastDayText(month);
    return { month, from: kstDate(first < from ? from : first), through: kstDate(last > to ? to : last) };
  });
}

export class FindAnalysisMonthly {
  constructor(
    private readonly reader: AnalysisMonthlyReader,
    private readonly axes: AnalysisTimeSeriesReader,
  ) {}

  execute(input: FindAnalysisMonthlyInput): Effect.Effect<
    AnalysisMonthlyResult,
    ProcurementDependencyUnavailable | OrganizationNotFound | AnalysisRegionNotFound,
    never
  > {
    return assertAnalysisAxesExist(this.axes, input.targetOrganizationId, input.comparisonScope).pipe(
      Effect.flatMap(() => Effect.tryPromise({
        try: () => this.reader.readMonthly({
          targetOrganizationId: input.targetOrganizationId,
          excludeAttemptId: input.excludeAttemptId,
          from: kstDayStart(input.period.from),
          before: kstDayAfter(input.period.to),
          dateBasis: input.dateBasis,
          floorRateMilli: rateTextMilli(input.floorRate),
          awardMethodCodeValueId: input.awardMethodCodeValueId,
          listCountMin: input.listCountMin,
          listCountMax: input.listCountMax,
          itemFilter: input.itemFilter,
          // 겹쳐 찍을 기관은 표시 축이라 달마다 값의 집합을 바꾸지 않는다(PDR-0007).
          overlayOrganizationIds: [],
          comparisonScope: input.comparisonScope,
          rateBasis: input.rateBasis,
          baseAmountRange: input.baseAmountRange,
        }),
        catch: (cause) => new ProcurementDependencyUnavailable(cause),
      })),
      Effect.map((reading) => {
        const target = statsByMonth(reading.target);
        const comparison = statsByMonth(reading.comparison);
        return {
          input,
          lineage: reading.lineage,
          months: reading.lineage === null ? [] : monthsOf(input.period.from, input.period.to).map((span) => ({
            ...span,
            target: target.get(span.month) ?? EMPTY_MONTH,
            comparison: comparison.get(span.month) ?? EMPTY_MONTH,
          })),
          targetTotal: total(reading.target),
          comparisonTotal: total(reading.comparison),
        };
      }),
    );
  }
}
