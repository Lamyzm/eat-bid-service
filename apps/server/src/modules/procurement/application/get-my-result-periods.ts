/**
 * @module 책임: 결과 화면 기간 집계 — 요청 계정의 고른 사업장들이 고른 달 구간(기본은 2017년 12월부터 이번 달까지)에 넣은 공고의 달마다·해마다·
 * 구간 전체 숫자, 고른 달의 날짜별 숫자, 사업장마다의 같은 숫자, 달마다 확정 리포트 발행 여부, 낙찰 금액·아깝게 놓친 공고·공고 점(opt-in,
 * #1244), 근거 — 를 모으는 use case를 소유한다(PDR-0035 결정 6, #1174, #1223, PDR-0038 결정 9).
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { LongComputation } from "../../../platform/event-loop/long-computation";
import { RegisteredBusinessForbidden } from "../../account/application/account-repository";
import { kstMonth, kstMonthSpan, kstMonthsBetween, shiftKstMonth, type KstMonth } from "../domain/kst-month";
import { AUCTION_LEDGER_CALCULATION_VERSION } from "./auction-ledger-row";
import { ProcurementDependencyUnavailable } from "./failures";
import type { MyLedgerBusiness } from "./my-auction-ledger";
import type { MyAuctionLedgerReader } from "./my-auction-ledger-reader";
import { readLedgerAuctions } from "./my-ledger-auctions";
import { comparedWonOf } from "./replay-comparison";
import { resultWindow, spanThrough, type MyResultTallyReader } from "./my-result-tallies";
import type { KstDate } from "../domain/kst-day";
import { nearMissPeriodsOf, resultPointsOf, type NearMissPeriods, type NearMissRecord, type ResultPointRecord } from "./result-period-extras";
import { resultPeriodsOf, type ResultFigures, type ResultPeriods, type ResultSpan } from "./result-period-tally";
import { splitCalculationVersion } from "../shared/value-split/application/account-replay-values";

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

/** 덧붙일 칸이다(#1244). 공개 계약 `MY_RESULT_PERIODS_INCLUDES`와 같다. */
export interface MyResultPeriodsIncludes {
  readonly wonAmount: boolean;
  readonly nearMiss: boolean;
  readonly points: boolean;
  /** `points`와 함께만 뜻이 있다(계약이 검사한다). */
  readonly pointMethods: boolean;
  /** 견준 공고에서만 센 내 낙찰이다. 확장의 `최근 1년`이 쓴다(#1707). */
  readonly comparedWon: boolean;
}

export const NO_RESULT_PERIODS_INCLUDES: MyResultPeriodsIncludes = { wonAmount: false, nearMiss: false, points: false, pointMethods: false, comparedWon: false };

/** 가장 가까운 공고에 기관을 붙인 것이다. 장부 읽기에서 그 공고가 사라졌으면(다른 스냅샷) 기관을 모르고 null이다. */
export type NearMissClosest = NonNullable<NearMissRecord["closest"]> & {
  readonly organization: { readonly organizationId: bigint; readonly label: string | null };
};
type WithOrganization<Period extends NearMissRecord> = Omit<Period, "closest"> & { readonly closest: NearMissClosest | null };
export interface MyResultNearMisses {
  readonly months: readonly WithOrganization<NearMissPeriods["months"][number]>[];
  readonly years: readonly WithOrganization<NearMissPeriods["years"][number]>[];
  readonly total: WithOrganization<NearMissPeriods["total"]>;
}

export interface MyResultPeriodsRecord extends ResultPeriods {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  /** 실제로 센 구간이다. 요청 구간을 기록 구간 안으로 바꾼 값이다(`servedSpan`). */
  readonly span: ResultSpan;
  /** 요청이 달을 고르지 않았으면 null이다. */
  readonly daysOfMonth: { readonly month: KstMonth; readonly days: readonly { readonly day: KstDate; readonly figures: ResultFigures }[] } | null;
  readonly reports: readonly { readonly month: KstMonth; readonly report: MyResultMonthReport }[];
  readonly businesses: readonly (ResultPeriods & { readonly registeredBusinessId: bigint; readonly linked: boolean })[];
  /** 견준 공고에서 센 내 낙찰이다. 묻지 않았으면 null이다. */
  readonly comparedWon: Awaited<ReturnType<typeof comparedWonOf>> | null;
  /** `include=near-miss`를 고르지 않았으면 null이다. */
  readonly nearMiss: MyResultNearMisses | null;
  /** `include=points`를 고르지 않았으면 null이다. */
  readonly points: { readonly total: number; readonly rows: readonly ResultPointRecord[] } | null;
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
    /** 가장 가까운 공고의 기관 이름을 장부와 같은 값으로 읽는다. */
    private readonly ledgerRows: MyAuctionLedgerReader,
    private readonly clock: Clock,
  ) {}

  execute(input: {
    readonly workspaceId: bigint;
    readonly businessIds: readonly bigint[] | null;
    /** 보내지 않으면 기록 구간 전부다. */
    readonly range?: ResultPeriodsRange;
    /** 날짜별 숫자를 낼 달이다. 센 구간 안인지는 계약이 검사했고, 기록 구간 밖(이번 달 뒤)이면 날짜가 없다. */
    readonly daysOfMonth?: KstMonth | null;
    readonly include?: MyResultPeriodsIncludes;
  }): Effect.Effect<MyResultPeriodsRecord, MyResultPeriodsFailure> {
    return Effect.tryPromise({
      try: (signal) => this.read(new LongComputation(signal), input.workspaceId, input.businessIds, input.range ?? WHOLE_RECORD, input.daysOfMonth ?? null, input.include ?? NO_RESULT_PERIODS_INCLUDES),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(
    work: LongComputation,
    workspaceId: bigint,
    businessIds: readonly bigint[] | null,
    range: ResultPeriodsRange,
    daysOfMonth: KstMonth | null,
    include: MyResultPeriodsIncludes,
  ): Promise<MyResultPeriodsRecord> {
    // 요청당 한 번 읽는다. 창의 끝과 이번 달이 같은 시각을 쓴다(AGENTS 17).
    const { asOf, span: record } = spanThrough(RESULT_PERIODS_FIRST_MONTH, this.clock);
    // 읽는 창이 센 구간과 같다. 줄은 개찰 달 하나에만 속하고 셈은 줄마다 따로라, 구간을 좁혀도 남은 달의 숫자는 그대로다.
    const span = servedSpan(record, range);
    // 방식 값은 선정 값과 같은 재생 읽기에서 고르므로 점의 방식 값을 물어도 읽기가 늘지 않는다.
    const withMethods = include.points && include.pointMethods;
    const read = await this.tallies.read(this.snapshot, { work, workspaceId, businessIds, span, asOf, withModels: withMethods });
    const nearMiss = include.nearMiss ? await nearMissPeriodsOf(work, read.tallies, span) : null;
    return {
      asOf,
      calculationVersion: splitCalculationVersion(RESULT_PERIODS_CALCULATION_VERSION, read.splitRule),
      span,
      ...await resultPeriodsOf(work, read.tallies, span, undefined, include.wonAmount),
      // 센 구간의 칸에서 낸다 — 같은 달 숫자(`months`)와 같은 줄이라 날짜를 더하면 그 달 숫자다.
      daysOfMonth: daysOfMonth === null ? null : { month: daysOfMonth, days: read.tallies.daysOf(daysOfMonth, undefined, include.wonAmount) },
      // 확정 리포트 보관(`app.report_*`, #743)이 아직 없어 발행된 달이 없다. 보관이 생기면 그 port로 이 자리를 채운다.
      reports: kstMonthsBetween(span.fromMonth, span.throughMonth).map((month) => ({ month, report: "not-issued" as const })),
      businesses: await work.map(read.selected, async (business) => ({
        registeredBusinessId: business.registeredBusinessId,
        linked: business.supplierPartyId !== null,
        ...await resultPeriodsOf(work, read.tallies, span, [business.registeredBusinessId], include.wonAmount),
      })),
      comparedWon: include.comparedWon ? await comparedWonOf(work, read.tallies, span) : null,
      nearMiss: nearMiss === null ? null : await this.withOrganizations(nearMiss, { span, asOf, selected: read.selected }),
      points: include.points ? await resultPointsOf(work, read.tallies, span, { withMethods }) : null,
      roundSummaryBuildId: read.roundSummary?.buildId ?? null,
      replayBuild: read.replayBuild,
    };
  }

  /** 가장 가까운 공고들의 기관을 장부 값으로 한 번에 읽어 붙인다. 공고는 기간 수만큼이라 적다. */
  private async withOrganizations(
    periods: NearMissPeriods,
    context: { readonly span: ResultSpan; readonly asOf: Temporal.Instant; readonly selected: readonly MyLedgerBusiness[] },
  ): Promise<MyResultNearMisses> {
    const records = [...periods.months, ...periods.years, periods.total];
    const ids = [...new Set(records.flatMap((record) => record.closest === null ? [] : [record.closest.auctionAttemptId]))];
    const auctions = await this.snapshot.run((handle) => readLedgerAuctions(handle, this.ledgerRows, {
      window: resultWindow(context.span, context.asOf),
      auctionAttemptIds: ids,
      selected: context.selected,
    }));
    const organizations = new Map(auctions.map((auction) => [auction.auctionAttemptId, { organizationId: auction.organizationId, label: auction.organizationLabel }]));
    const attach = <Period extends NearMissRecord>(record: Period): WithOrganization<Period> => {
      const organization = record.closest === null ? undefined : organizations.get(record.closest.auctionAttemptId);
      // 장부 읽기가 다른 스냅샷이라 그 사이 사라진 공고는 기관을 지어내지 않고 가장 가까운 공고를 비운다(AGENTS 3). 수는 그대로다.
      return { ...record, closest: record.closest === null || organization === undefined ? null : { ...record.closest, organization } };
    };
    return { months: periods.months.map(attach), years: periods.years.map(attach), total: attach(periods.total) };
  }
}
