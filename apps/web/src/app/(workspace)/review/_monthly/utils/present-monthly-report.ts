/**
 * @module 책임: 성적 화면 맨 위 월별 보고(PDR-0018, #1147)의 숫자 — 셈할 공고 고르기와 셈 밖 까닭, 사업장마다 그 달의 `내 값`·`eatbid 값`
 * 낙찰 건수·금액, 공고 기준 합계와 머리 줄, 펼친 사업장의 달별 표와 그 달 셈한 공고 목록 — 을 장부 줄에서 한 규칙으로 센다.
 *
 * 셈할 공고는 사업장이 넣었고 낙찰방식이 (eaT, 낙찰방식, `003`)이며 결과가 난 공고다. `내 값`은 그 공고에서 실제로 딴 것을 값 유무와
 * 상관없이 세고, `eatbid 값`은 그중 지금 방식으로 다시 계산한 값(PDR-0034)이 있는 공고에서 그 값이었다면 땄을 것을 센다. 다시 계산한 값이
 * 없는 공고 수는 따로 밝힌다. 낙찰방식이 관측되지 않은 공고는 최저가 낙찰이라고 추측하지 않고 따로 센다(AGENTS 3).
 *
 * `평소 방식 값`은 기울기 검사의 허용 폭(#739)이 정해지기 전이라 통과한 사업장이 없다. 그래서 그 열은 이 조립이 내지 않고, 화면은 열을 두지
 * 않으며 표지를 `평소 방식 값 없음`으로 둔다(PDR-0018 결정 3·5).
 */
import { Temporal } from '@eatbid/domain';

import { eatbidStateOf } from '@/entities/auction-ledger/utils/ledger-result';
import { inSampleOf } from '@/entities/auction-ledger/utils/replay-values';
import { sumAtScale } from '@/shared/lib/decimal-sum';

import { amountText, type WinTally } from '@/app/(workspace)/review/_utils/report-numbers';

import {
  EXCLUSION_REASONS,
  EXCLUSION_WORD,
  exclusionOf,
  type ExclusionReason,
  type ReportRow
} from './report-scope';

export type { ReportRow } from './report-scope';

/** 원 금액 문자열의 소수 자리다(계약 moneyWire는 소수 둘째까지). */
const MONEY_SCALE = 2;

export interface ReportBusiness {
  readonly businessId: string;
  readonly name: string;
  readonly rows: readonly ReportRow[];
}

export interface CountedNotice {
  readonly auctionId: string;
  /** "11.24 (화)" 꼴 개찰 날이다. */
  readonly dayText: string;
  readonly organization: string;
  /** 낙찰 값(기초금액 대비 %)이다. 예정가격을 몰라 옮길 수 없으면 null이다. */
  readonly winningRate: string | null;
  /** 넣은 값이다. 예정가격을 몰라 옮길 수 없으면 null이다. */
  readonly mineRate: string | null;
  readonly mineResult: NoticeResult;
  /** 다시 계산한 eatbid 값이다. 계산한 값이 없으면 null이고 결과도 null이다. */
  readonly oursRate: string | null;
  readonly oursResult: NoticeResult | null;
  /** 그 값이 표본 안 달의 값이다. */
  readonly oursInSample: boolean;
  /** 내 금액과 eatbid 값 금액이 원 단위로 다르다. */
  readonly differs: boolean;
}

export type NoticeResult = 'won' | 'below' | 'lost';

export interface MonthLine {
  readonly month: string;
  /** "11월" 꼴이다. 해가 바뀌면 "2025년 12월"이다. */
  readonly label: string;
  readonly counted: number;
  readonly mine: WinTally;
  readonly ours: WinTally;
  /** 그 달 eatbid 값에 표본 안 달의 값이 섞였다. */
  readonly inSample: boolean;
}

export interface BusinessLine {
  readonly businessId: string;
  readonly name: string;
  /** 그 달 이 사업장이 넣은 공고 수다. */
  readonly placed: number;
  /** 셈한 공고 어디에도 다시 계산한 eatbid 값이 없다 — 화면은 eatbid 값 칸을 비운다(0건과 가른다). */
  readonly noValue: boolean;
  readonly counted: number;
  readonly mine: WinTally;
  readonly ours: WinTally;
  /** 펼친 표: 창 안에서 셈한 공고가 있던 달, 최근 달이 위다(보고 달까지만). */
  readonly months: readonly MonthLine[];
  /** 그 달 셈한 공고, 개찰이 늦은 것이 위다. */
  readonly notices: readonly CountedNotice[];
}

export interface ExclusionCount {
  readonly reason: ExclusionReason;
  readonly word: string;
  readonly count: number;
}

export interface MonthlyReportView {
  readonly month: string;
  /** "11월 리포트"다. */
  readonly title: string;
  /** "개찰 11월 1일~30일"이다. */
  readonly periodText: string;
  /** 머리 줄은 공고 기준이다 — 집 사업장 둘이 넣은 공고는 하나로 센다(PDR-0018 §1.1). */
  readonly placed: number;
  readonly counted: number;
  readonly excluded: number;
  readonly exclusions: readonly ExclusionCount[];
  /** 셈한 공고 중 eatbid 값을 계산하지 못한 공고 수다(공고 기준). 그 공고는 `eatbid 값` 칸에서만 빠진다. */
  readonly withoutValue: number;
  readonly businesses: readonly BusinessLine[];
  /** 사업장이 둘 이상일 때만 있다. 공고 기준 합계다 — 한 공고를 두 사업장이 땄다고 두 번 세지 않는다. */
  readonly total: {
    readonly counted: number;
    readonly mine: WinTally;
    readonly ours: WinTally;
  } | null;
}

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;

function kstDate(instant: string): Temporal.PlainDate {
  return Temporal.Instant.from(instant).toZonedDateTimeISO('Asia/Seoul').toPlainDate();
}

function dayText(instant: string): string {
  const date = kstDate(instant);
  return `${date.month}.${String(date.day).padStart(2, '0')} (${WEEKDAYS[date.dayOfWeek - 1]})`;
}

export function monthLabel(month: string, reportYear: number): string {
  const value = Temporal.PlainYearMonth.from(month);
  return value.year === reportYear ? `${value.month}월` : `${value.year}년 ${value.month}월`;
}

function periodTextOf(month: string): string {
  const value = Temporal.PlainYearMonth.from(month);
  return `개찰일 ${value.month}월 1일~${value.daysInMonth}일`;
}

function isCounted(row: ReportRow): boolean {
  return row.own !== null && exclusionOf(row) === null;
}

function oursWon(row: ReportRow): boolean {
  return eatbidStateOf(row) === 'won';
}

function mineAmount(row: ReportRow): string | null {
  return row.own?.value?.amount.amount ?? null;
}

function oursAmount(row: ReportRow): string | null {
  return row.eatbid.state === 'value' ? row.eatbid.value.amount.amount : null;
}

function tallies(rows: readonly ReportRow[]): { mine: WinTally; ours: WinTally } {
  const mineWon = rows.filter((row) => row.own?.won === true);
  const oursWonRows = rows.filter(oursWon);
  return {
    mine: { count: mineWon.length, amountText: amountText(mineWon.map(mineAmount)) },
    ours: { count: oursWonRows.length, amountText: amountText(oursWonRows.map(oursAmount)) }
  };
}

function resultOf(state: ReturnType<typeof eatbidStateOf>): NoticeResult {
  if (state === 'won') return 'won';
  return state === 'below' ? 'below' : 'lost';
}

function hasValue(row: ReportRow): boolean {
  return row.eatbid.state === 'value';
}

function noticeOf(row: ReportRow): CountedNotice {
  const mineValue = row.own?.value ?? null;
  const ours = row.eatbid.state === 'value' ? row.eatbid.value : null;
  return {
    auctionId: row.auctionId,
    dayText: dayText(row.openedAt),
    organization: row.organization.label ?? '이름 모름',
    winningRate: row.outcome.state === 'awarded' ? (row.outcome.winning?.rate.value ?? null) : null,
    mineRate: mineValue?.rate.value ?? null,
    mineResult: row.own?.won === true ? 'won' : row.own?.belowFloor === true ? 'below' : 'lost',
    oursRate: ours?.rate.value ?? null,
    oursResult: ours === null ? null : resultOf(eatbidStateOf(row)),
    oursInSample: inSampleOf(row),
    differs: mineValue !== null && ours !== null && mineValue.amount.amount !== ours.amount.amount
  };
}

function monthLinesOf(
  rows: readonly ReportRow[],
  reportMonth: string,
  reportYear: number
): MonthLine[] {
  const byMonth = new Map<string, ReportRow[]>();
  for (const row of rows) {
    if (!isCounted(row) || row.openedMonth > reportMonth) continue;
    byMonth.set(row.openedMonth, [...(byMonth.get(row.openedMonth) ?? []), row]);
  }
  return [...byMonth.entries()]
    .toSorted(([left], [right]) => right.localeCompare(left))
    .map(([month, monthRows]) => ({
      month,
      label: monthLabel(month, reportYear),
      counted: monthRows.length,
      ...tallies(monthRows),
      inSample: monthRows.some(inSampleOf)
    }));
}

function businessLineOf(business: ReportBusiness, month: string, reportYear: number): BusinessLine {
  const placed = business.rows.filter((row) => row.own !== null && row.openedMonth === month);
  const counted = placed.filter(isCounted);
  return {
    businessId: business.businessId,
    name: business.name,
    placed: placed.length,
    noValue: counted.length > 0 && !counted.some(hasValue),
    counted: counted.length,
    ...tallies(counted),
    months: monthLinesOf(business.rows, month, reportYear),
    notices: counted
      .toSorted((left, right) => right.openedAt.localeCompare(left.openedAt))
      .map(noticeOf)
  };
}

/** 공고 기준 합계다. 한 공고에서 집 사업장 중 하나라도 땄으면 그 공고 하나를 딴 것이고, 금액은 그중 가장 낮은 낙찰 금액이다. */
function totalOf(businesses: readonly ReportBusiness[], month: string): MonthlyReportView['total'] {
  const counted = new Map<string, ReportRow[]>();
  for (const business of businesses)
    for (const row of business.rows)
      if (row.openedMonth === month && isCounted(row))
        counted.set(row.auctionId, [...(counted.get(row.auctionId) ?? []), row]);
  // 금액은 Number 없이 정수 단위로 견준다(AGENTS 15). 모르는 금액이 하나라도 있으면 모름(null)이다.
  const pickLowest = (amounts: readonly (string | null)[]): string | null => {
    if (amounts.some((amount) => amount === null)) return null;
    const known = amounts as readonly string[];
    return known.reduce((lowest, amount) =>
      sumAtScale([amount], MONEY_SCALE) < sumAtScale([lowest], MONEY_SCALE) ? amount : lowest
    );
  };
  const mineAmounts: (string | null)[] = [];
  const oursAmounts: (string | null)[] = [];
  for (const rows of counted.values()) {
    const mineWon = rows.filter((row) => row.own?.won === true);
    if (mineWon.length > 0) mineAmounts.push(pickLowest(mineWon.map(mineAmount)));
    const oursWonRows = rows.filter(oursWon);
    if (oursWonRows.length > 0) oursAmounts.push(pickLowest(oursWonRows.map(oursAmount)));
  }
  return {
    counted: counted.size,
    mine: { count: mineAmounts.length, amountText: amountText(mineAmounts) },
    ours: { count: oursAmounts.length, amountText: amountText(oursAmounts) }
  };
}

export function presentMonthlyReport(
  businesses: readonly ReportBusiness[],
  month: string
): MonthlyReportView {
  const reportYear = Temporal.PlainYearMonth.from(month).year;
  // 머리 줄은 공고 기준이다. 한 공고를 셈한 사업장이 하나라도 있으면 셈한 공고이고, 아니면 첫 사업장 줄의 까닭으로 센다.
  const placedNotices = new Map<string, ReportRow[]>();
  for (const business of businesses)
    for (const row of business.rows)
      if (row.own !== null && row.openedMonth === month)
        placedNotices.set(row.auctionId, [...(placedNotices.get(row.auctionId) ?? []), row]);
  const reasons = new Map<ExclusionReason, number>();
  let counted = 0;
  let withoutValue = 0;
  for (const rows of placedNotices.values()) {
    const countedRows = rows.filter(isCounted);
    if (countedRows.length > 0) {
      counted += 1;
      if (!countedRows.some(hasValue)) withoutValue += 1;
      continue;
    }
    const reason = exclusionOf(rows[0] as ReportRow) ?? 'result-unknown';
    reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  }
  const value = Temporal.PlainYearMonth.from(month);
  return {
    month,
    title: `${value.month}월 리포트`,
    periodText: periodTextOf(month),
    placed: placedNotices.size,
    counted,
    excluded: placedNotices.size - counted,
    exclusions: EXCLUSION_REASONS.flatMap((reason) => {
      const count = reasons.get(reason) ?? 0;
      return count === 0 ? [] : [{ reason, word: EXCLUSION_WORD[reason], count }];
    }),
    withoutValue,
    businesses: businesses.map((business) => businessLineOf(business, month, reportYear)),
    total: businesses.length > 1 ? totalOf(businesses, month) : null
  };
}
