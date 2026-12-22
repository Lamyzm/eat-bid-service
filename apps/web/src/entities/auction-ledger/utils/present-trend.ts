/**
 * @module 책임: 성적 화면 사업장 판 아래쪽의 달별 추이(고른 3·6·12달, 달마다 넣은 공고·두 줄의 낙찰 수와 금액·하한 위 비율)와 그
 * 기간 합계를 만든다. 넣은 공고가 없는 달과 낙찰로 끝난 공고가 없는 달은 0으로 채우지 않고 끊긴 달로 둔다(#311 인수 기준). eatbid 값은
 * 로더가 지금 방식으로 다시 계산한 값(PDR-0034)이고, 내 값 낙찰은 위 월별 보고처럼 eatbid 값 유무와 상관없이 센다 — 같은 화면의 같은 달이
 * 두 숫자로 보이지 않게 한다.
 *
 * 달 줄은 위 석 달 칸과 같은 함수(`report-numbers`)로 센다. 그래서 석 달 보기의 달 줄 합은 위 칸과 같다.
 */
import type { Temporal } from '@eatbid/domain';

import type { LedgerScoreRow } from './ledger-result';
import { awardedRows, closedMonths } from './ledger-score';
import { floorTally, mineTally, oursTally, type Ratio, type WinTally } from './report-numbers';
import { rangeTextOf } from './report-period';
import type { ReviewScreenHref } from './review-href';

/** 달별 추이를 볼 수 있는 기간(달)이다. 주소의 `months` 값이 이 중 하나다. */
export const TREND_MONTHS = [3, 6, 12] as const;
export type TrendMonths = (typeof TREND_MONTHS)[number];
export const DEFAULT_TREND_MONTHS: TrendMonths = 6;

/** 기간 고르개의 칸 하나다. 가는 주소는 화면이 정한다. */
export interface TrendOption {
  readonly months: TrendMonths;
  readonly href: ReviewScreenHref;
  readonly selected: boolean;
}

export type MonthGap =
  /** 이 사업장이 그달 넣은 공고가 없다. */
  | { readonly kind: 'no-notice' }
  /** 넣은 공고는 있지만 낙찰로 끝난 공고가 없다. 모두 유찰이면 `failed`가 참이다. */
  | { readonly kind: 'no-result'; readonly failed: boolean };

export interface TrendMonth {
  /** `2026-09` 꼴이다. 결과 화면의 그 달로 가는 주소에 쓴다. */
  readonly month: string;
  /** "9월" 꼴이다. */
  readonly monthText: string;
  /** 해가 바뀌는 자리(기간 첫 달·1월)에서만 "2026년"이고, 그 밖에는 null이다. */
  readonly yearText: string | null;
  readonly placed: number;
  readonly mine: WinTally;
  readonly ours: WinTally;
  /** 낙찰 수를 셀 수 없는 달이면 그 까닭이다. 셀 수 있으면 null이다. */
  readonly gap: MonthGap | null;
  readonly floorAbove: Ratio;
}

export interface TrendView {
  readonly months: TrendMonths;
  /** "2026년 6월부터 11월" 꼴이다. */
  readonly rangeText: string;
  readonly placed: number;
  readonly mine: number;
  readonly ours: number;
  readonly cells: readonly TrendMonth[];
}

/** 끊긴 달의 까닭을 화면 말로 옮긴다. 그림과 표가 같은 말을 쓴다. */
export function gapText(gap: MonthGap): string {
  if (gap.kind === 'no-notice') return '공고 없음';
  return gap.failed ? '유찰' : '결과 모름';
}

function gapOf(rows: readonly LedgerScoreRow[]): MonthGap | null {
  if (rows.length === 0) return { kind: 'no-notice' };
  if (awardedRows(rows).length > 0) return null;
  return { kind: 'no-result', failed: rows.every((row) => row.outcome.state === 'failed') };
}

export function presentTrend(
  rows: readonly LedgerScoreRow[],
  current: Temporal.PlainYearMonth,
  months: TrendMonths
): TrendView {
  const window = closedMonths(current, months);
  const first = window[0] ?? current;
  const last = window[window.length - 1] ?? current;
  const crossesYear = first.year !== last.year;
  const placed = rows.filter((row) => row.own !== null);
  const cells = window.map((month, index): TrendMonth => {
    const key = month.toString();
    const monthRows = placed.filter((row) => row.openedMonth === key);
    const gap = gapOf(monthRows);
    return {
      month: key,
      monthText: `${month.month}월`,
      yearText: crossesYear && (index === 0 || month.month === 1) ? `${month.year}년` : null,
      placed: monthRows.length,
      mine: mineTally(monthRows, awardedRows),
      ours: oursTally(monthRows),
      gap,
      floorAbove: floorTally(monthRows).above
    };
  });
  return {
    months,
    rangeText: rangeTextOf(first, last, true),
    placed: cells.reduce((sum, cell) => sum + cell.placed, 0),
    mine: cells.reduce((sum, cell) => sum + cell.mine.count, 0),
    ours: cells.reduce((sum, cell) => sum + cell.ours.count, 0),
    cells
  };
}
