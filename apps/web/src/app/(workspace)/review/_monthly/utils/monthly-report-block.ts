/**
 * @module 책임: 성적 화면 조립이 월별 보고 한 덩이(보고 달 고르기·근거 시각·사업장별 숫자)를 장부 읽기 결과에서 만들고, 주소의 달을 창
 * 안의 닫힌 달로 좁히며, 같은 화면의 달별 그림이 보고와 같은 공고만 세도록 줄을 거른다(#1147).
 */
import { Temporal } from '@eatbid/domain';

import type { BusinessAuctionLedgerRead } from '@/api/account/server';

import {
  buildReviewRoute,
  type ReviewRoute,
  type TrendMonths
} from '@/app/(workspace)/review/_utils/review-search';

import { monthLabel, presentMonthlyReport, type MonthlyReportView } from './present-monthly-report';
import { exclusionOf, type ReportRow } from './report-scope';

export interface ReportMonthChoice {
  readonly month: string;
  readonly label: string;
  readonly href: ReviewRoute;
  readonly selected: boolean;
}

export interface MonthlyReportBlock {
  readonly view: MonthlyReportView;
  /** "12월 7일 오후 12:00 기준" 꼴 장부 산출 시각이다(AGENTS 7). */
  readonly asOfText: string;
  /** 지난 리포트 고르기 칸이다. 최근 달이 위다. */
  readonly monthChoices: readonly ReportMonthChoice[];
}

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** 주소의 달이 형식에 맞고 창 안이면 그 달, 아니면 창의 끝 달(지난달)이다. */
export function reportMonthOf(
  asked: string | null,
  window: { readonly fromMonth: string; readonly throughMonth: string }
): string {
  if (asked === null || !MONTH_PATTERN.test(asked)) return window.throughMonth;
  return asked >= window.fromMonth && asked <= window.throughMonth ? asked : window.throughMonth;
}

/** 최저가 낙찰(003) 공고만 남긴다. 낙찰방식이 다르거나 모르는 공고는 보고가 세지 않는 공고다. */
export function scopedRows<Row extends ReportRow>(rows: readonly Row[]): Row[] {
  return rows.filter((row) => {
    const reason = exclusionOf(row);
    return reason !== 'award-method-unknown' && reason !== 'not-lowest-price';
  });
}

function asOfTextOf(instants: readonly string[]): string {
  const latest = instants.toSorted().at(-1);
  if (latest === undefined) return '';
  const time = Temporal.Instant.from(latest).toZonedDateTimeISO('Asia/Seoul');
  const half = time.hour < 12 ? '오전' : '오후';
  const hour = time.hour % 12 === 0 ? 12 : time.hour % 12;
  return `${time.month}월 ${time.day}일 ${half} ${hour}:${String(time.minute).padStart(2, '0')} 기준`;
}

function monthsBetween(fromMonth: string, throughMonth: string): string[] {
  const months: string[] = [];
  let cursor = Temporal.PlainYearMonth.from(throughMonth);
  const first = Temporal.PlainYearMonth.from(fromMonth);
  while (Temporal.PlainYearMonth.compare(cursor, first) >= 0) {
    months.push(cursor.toString());
    cursor = cursor.subtract({ months: 1 });
  }
  return months;
}

export function monthlyReportBlockOf(input: {
  readonly ledgers: readonly {
    readonly business: { readonly businessId: string; readonly name: string };
    readonly read: BusinessAuctionLedgerRead;
  }[];
  readonly month: string;
  readonly window: { readonly fromMonth: string; readonly throughMonth: string };
  readonly months: TrendMonths;
  /** 주소에 실린 사업장이다. 달을 바꿔도 남긴다. */
  readonly business: string | null;
}): MonthlyReportBlock {
  const read = input.ledgers.flatMap(({ business, read: ledger }) =>
    ledger.kind === 'ledger' ? [{ ...business, response: ledger.response }] : []
  );
  const latestYear = Temporal.PlainYearMonth.from(input.window.throughMonth).year;
  return {
    view: presentMonthlyReport(
      read.map(({ businessId, name, response }) => ({ businessId, name, rows: response.rows })),
      input.month
    ),
    asOfText: asOfTextOf(read.map(({ response }) => response.asOf)),
    monthChoices: monthsBetween(input.window.fromMonth, input.window.throughMonth).map((month) => ({
      month,
      label: `${monthLabel(month, latestYear)} 리포트`,
      // 지난달은 주소에서 뺀다 — 같은 화면이 두 주소를 갖지 않게 한다.
      href: buildReviewRoute({
        months: input.months,
        business: input.business,
        month: month === input.window.throughMonth ? null : month
      }),
      selected: month === input.month
    }))
  };
}
