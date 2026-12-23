/**
 * @module 책임: 결과 화면 기간 집계 — 요청 계정의 고른 사업장들이 고른 달 구간(기본은 2017년 12월부터 이번 달까지)에 넣은 공고의 달마다·해마다·
 * 구간 전체 숫자, 고른 달의 날짜별 숫자, 사업장마다의 같은 숫자, 달마다 확정 리포트 발행 여부, 근거 — 를 모으는 use case를 소유한다(PDR-0035
 * 결정 6, #1174, #1223, PDR-0038 결정 9).
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../account/application/account-repository";
import { kstMonth, kstMonthSpan, kstMonthsBetween, shiftKstMonth, type KstMonth } from "../domain/kst-month";
import { AUCTION_LEDGER_CALCULATION_VERSION } from "./auction-ledger-row";
import { ProcurementDependencyUnavailable } from "./failures";
import { spanThrough, type MyResultTallyReader } from "./my-result-tallies";
import type { KstDate } from "../domain/kst-day";
import { resultPeriodsOf, type ResultFigures, type ResultPeriods, type ResultSpan } from "./result-period-tally";

/**
 * 결과 기록이 시작하는 달이다. 우리가 가진 eaT 개찰 결과가 2017년 12월부터다(PDR-0035 결정 6). 공개 계약 `resultPeriodsFirstMonth`와 같다.
 */
export const RESULT_PERIODS_FIRST_MONTH: KstMonth = kstMonth("2017-12");

/**
 * 기간 셈의 판이다. 줄과 결과 말은 장부 규칙(`AUCTION_LEDGER_CALCULATION_VERSION`)을 따르므로 둘을 함께 적는다 — 장부 규칙이 바뀌면 같은
 * 기간 셈 판이라도 숫자가 바뀐다. 달·해로 묶는 규칙이나 다시 계산한 값을 세는 규칙을 바꾸면 앞 판을 올린다(AGENTS 7).
 */
export const RESULT_PERIODS_CALCULATION_VERSION = `periods-1+${AUCTION_LEDGER_CALCULATION_VERSION}`;

export type MyResultMonthReport = "issued" | "not-issued";

export interface MyResultPeriodsRecord extends ResultPeriods {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  /** 실제로 센 구간이다. 요청 구간을 기록 구간 안으로 바꾼 값이다(`servedSpan`). */
  readonly span: ResultSpan;
  /** 요청이 달을 고르지 않았으면 null이다. */
  readonly daysOfMonth: { readonly month: KstMonth; readonly days: readonly { readonly day: KstDate; readonly figures: ResultFigures }[] } | null;
  readonly reports: readonly { readonly month: KstMonth; readonly report: MyResultMonthReport }[];
  readonly businesses: readonly (ResultPeriods & { readonly registeredBusinessId: bigint; readonly linked: boolean })[];
  readonly roundSummaryBuildId: bigint | null;
  readonly replayBuild: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
}

export type MyResultPeriodsFailure = ProcurementDependencyUnavailable | RegisteredBusinessForbidden;

/** 요청이 고른 달 구간이다. null인 쪽은 기록 구간의 끝(기록 첫 달·이번 달)이다. 시간순인지는 계약이 이미 검사했다. */
export interface ResultPeriodsRange {
  readonly fromMonth: KstMonth | null;
  readonly throughMonth: KstMonth | null;
}

export const WHOLE_RECORD: ResultPeriodsRange = { fromMonth: null, throughMonth: null };

/**
 * 요청 구간을 기록 구간(기록 첫 달 ~ 이번 달) 안의 구간으로 바꾼다. 응답에 센 구간이 있어 화면은 무엇을 받았는지 안다. 양끝을 같은 규칙으로
 * 바꾸므로 시간순인 요청은 시간순인 구간이 된다.
 * - 이른 달은 기록 첫 달로 바꾼다. 연도 목록의 첫 해(2017)를 고르면 화면은 그해 1~12월을 보내고, 기록은 12월부터라 12월만 센다. 구간 전체가
 *   기록 앞인 요청은 계약이 400으로 막는다.
 * - 늦은 달은 이번 달로 바꾼다. web과 서버의 시계가 달 경계에서 몇 초 어긋나도(web은 1월, 서버는 아직 12월) 화면이 오류 대신 숫자를 받게
 *   하려는 것이다.
 */
export function servedSpan(record: ResultSpan, range: ResultPeriodsRange): ResultSpan {
  const within = (month: KstMonth): KstMonth => {
    if (kstMonthSpan(record.fromMonth, month) < 1) return record.fromMonth;
    if (kstMonthSpan(month, record.throughMonth) < 1) return record.throughMonth;
    return month;
  };
  return {
    fromMonth: range.fromMonth === null ? record.fromMonth : within(range.fromMonth),
    throughMonth: range.throughMonth === null ? record.throughMonth : within(range.throughMonth),
  };
}

/**
 * 첫 달을 고르지 않으면 끝 달까지 `months`달인 구간이다(홈 펼침 칸의 기본 12달 — 낙찰 업체 순위·값 방식 집계). 끝 달은 `servedSpan`과 같은
 * 규칙으로 기록 구간 안에 넣고, 첫 달이 기록 첫 달보다 앞이면 기록 첫 달이다.
 */
export function trailingSpan(record: ResultSpan, range: ResultPeriodsRange, months: number): ResultSpan {
  const served = servedSpan(record, range);
  if (range.fromMonth !== null) return served;
  const first = shiftKstMonth(served.throughMonth, 1 - months);
  return { fromMonth: kstMonthSpan(record.fromMonth, first) < 1 ? record.fromMonth : first, throughMonth: served.throughMonth };
}

export class GetMyResultPeriods {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly tallies: MyResultTallyReader,
    private readonly clock: Clock,
  ) {}

  execute(input: {
    readonly workspaceId: bigint;
    readonly businessIds: readonly bigint[] | null;
    /** 보내지 않으면 기록 구간 전부다. */
    readonly range?: ResultPeriodsRange;
    /** 날짜별 숫자를 낼 달이다. 센 구간 안인지는 계약이 검사했고, 기록 구간 밖(이번 달 뒤)이면 날짜가 없다. */
    readonly daysOfMonth?: KstMonth | null;
  }): Effect.Effect<MyResultPeriodsRecord, MyResultPeriodsFailure> {
    return Effect.tryPromise({
      try: () => this.read(input.workspaceId, input.businessIds, input.range ?? WHOLE_RECORD, input.daysOfMonth ?? null),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(
    workspaceId: bigint,
    businessIds: readonly bigint[] | null,
    range: ResultPeriodsRange,
    daysOfMonth: KstMonth | null,
  ): Promise<MyResultPeriodsRecord> {
    // 요청당 한 번 읽는다. 창의 끝과 이번 달이 같은 시각을 쓴다(AGENTS 17).
    const { asOf, span: record } = spanThrough(RESULT_PERIODS_FIRST_MONTH, this.clock);
    // 읽는 창이 센 구간과 같다. 줄은 개찰 달 하나에만 속하고 셈은 줄마다 따로라, 구간을 좁혀도 남은 달의 숫자는 그대로다.
    const span = servedSpan(record, range);
    const read = await this.tallies.read(this.snapshot, { workspaceId, businessIds, span, asOf });
    return {
      asOf,
      calculationVersion: RESULT_PERIODS_CALCULATION_VERSION,
      span,
      ...resultPeriodsOf(read.tallies, span),
      // 센 구간의 칸에서 낸다 — 같은 달 숫자(`months`)와 같은 줄이라 날짜를 더하면 그 달 숫자다.
      daysOfMonth: daysOfMonth === null ? null : { month: daysOfMonth, days: read.tallies.daysOf(daysOfMonth) },
      // 확정 리포트 보관(`app.report_*`, #743)이 아직 없어 발행된 달이 없다. 보관이 생기면 그 port로 이 자리를 채운다.
      reports: kstMonthsBetween(span.fromMonth, span.throughMonth).map((month) => ({ month, report: "not-issued" as const })),
      businesses: read.selected.map((business) => ({
        registeredBusinessId: business.registeredBusinessId,
        linked: business.supplierPartyId !== null,
        ...resultPeriodsOf(read.tallies, span, [business.registeredBusinessId]),
      })),
      roundSummaryBuildId: read.roundSummaryBuildId,
      replayBuild: read.replayBuild,
    };
  }
}
