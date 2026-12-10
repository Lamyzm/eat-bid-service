/**
 * @module 책임: 성적 화면 사업장 판 위쪽(지난 석 달)의 숫자 — 결론 표지, 넣은 공고 수, 두 줄(eatbid 값·내 값)의 낙찰 수·금액·낙찰 없는
 * 달, 하한 위 비율·낙찰 비율 — 를 사업장마다 따로 계산한다. 같은 집 사업장을 더하지 않는다(#311 인수 기준).
 *
 * 낙찰 수·분모·결론 표지는 결과 화면 띠와 같은 장부 규칙(`ledger-score`)으로 센다. 그래서 같은 석 달이면 두 화면의 숫자가 같다.
 */
import type { LedgerScoreRow } from '@/entities/auction-ledger/utils/ledger-result';
import { Temporal } from '@eatbid/domain';

import {
  awardedRows,
  closedMonths,
  comparedRows,
  computedMonthsOf,
  scoreLedger,
  verdictOf,
  type NoValueReason,
  type Verdict
} from '@/entities/auction-ledger/utils/ledger-score';

import {
  floorTally,
  mineTally,
  oursTally,
  type FloorTally,
  type WinTally
} from '@/app/(workspace)/review/_utils/report-numbers';
import { rangeTextOf } from '@/app/(workspace)/review/_utils/report-period';

const REPORT_MONTHS = 3;

export interface SeriesLine extends WinTally {
  /** 낙찰이 없던 달 수다. 분모는 견준 공고가 있던 달(`countedMonths`)이다. */
  readonly emptyMonths: number;
}

export interface BusinessReport {
  readonly businessId: string;
  readonly name: string;
  /** 지난 석 달에 이 사업장이 넣은 공고 수다. */
  readonly placed: number;
  readonly verdict: Verdict;
  /** 두 줄의 분모(eatbid 값이 있고 낙찰로 끝난 공고 수)다. 석 달 내내 값이 없었으면 낙찰로 끝난 넣은 공고 수다. */
  readonly compared: number;
  readonly failedExcluded: number;
  readonly unknownExcluded: number;
  readonly ours: SeriesLine;
  readonly mine: SeriesLine;
  /** 견준 공고가 하나라도 있던 달 수다. */
  readonly countedMonths: number;
  /** 넣은 공고에 eatbid 값이 하나도 없을 때 그 까닭이다. 값이 하나라도 있으면 null이다. */
  readonly noValue: NoValueReason | null;
  readonly floor: FloorTally;
}

export interface ReportPeriod {
  /** "9월부터 11월" 꼴이다. 해가 걸치면 앞에 해를 붙인다. */
  readonly rangeText: string;
  readonly months: readonly string[];
}

export function reportPeriod(current: Temporal.PlainYearMonth): ReportPeriod {
  const months = closedMonths(current, REPORT_MONTHS);
  const first = months[0] ?? current;
  const last = months[months.length - 1] ?? current;
  return {
    rangeText: rangeTextOf(first, last, first.year !== current.year),
    months: months.map((month) => month.toString())
  };
}

function seriesLine(
  tally: WinTally,
  monthly: readonly { readonly counted: boolean; readonly wins: number }[]
): SeriesLine {
  return {
    ...tally,
    emptyMonths: monthly.filter((month) => month.counted && month.wins === 0).length
  };
}

export function presentReport(
  business: {
    readonly businessId: string;
    readonly name: string;
    readonly rows: readonly LedgerScoreRow[];
  },
  period: ReportPeriod,
  current: Temporal.PlainYearMonth
): BusinessReport {
  const months = new Set(period.months);
  const placedRows = business.rows.filter((row) => row.own !== null && months.has(row.openedMonth));
  const comparison = scoreLedger(business.rows, months);
  // 띠와 같은 줄로 세야 달 줄과 위 칸이 맞는다. 석 달 내내 값이 없었으면 낙찰로 끝난 공고 전체가 그 줄이다(#438).
  const pick = comparison.noValue === null ? comparedRows : awardedRows;
  const byMonth = period.months.map((month) => {
    const rows = placedRows.filter((row) => row.openedMonth === month);
    return {
      counted: pick(rows).length > 0,
      mine: mineTally(rows, pick).count,
      ours: oursTally(rows).count
    };
  });
  return {
    businessId: business.businessId,
    name: business.name,
    placed: placedRows.length,
    verdict: verdictOf({
      computedMonths: computedMonthsOf(business.rows, current),
      ...comparison
    }),
    compared: comparison.compared,
    failedExcluded: comparison.failedExcluded,
    unknownExcluded: comparison.unknownExcluded,
    ours: seriesLine(
      oursTally(placedRows),
      byMonth.map((month) => ({ counted: month.counted, wins: month.ours }))
    ),
    mine: seriesLine(
      mineTally(placedRows, pick),
      byMonth.map((month) => ({ counted: month.counted, wins: month.mine }))
    ),
    countedMonths: byMonth.filter((month) => month.counted).length,
    noValue: comparison.noValue,
    floor: floorTally(placedRows)
  };
}
