/**
 * @module 책임: 성적 화면 사업장 판 아래쪽의 달별 추이(고른 3·6·12달, 달마다 넣은 공고·두 줄의 낙찰 수와 금액·하한 위 비율)와 그
 * 기간 합계를 만든다. 넣은 공고가 없는 달과 eatbid 값이 없는 달은 0으로 채우지 않고 끊긴 달로 둔다(#311 인수 기준). 입금 확인 전 달에
 * 미리 계산해 둔 값이 있으면 그 값으로 따로 견주되 합계에는 넣지 않는다(#394).
 *
 * 달 줄은 위 석 달 칸과 같은 함수(`report-numbers`)로 센다. 그래서 석 달 보기의 달 줄 합은 위 칸과 같다.
 */
import type { LedgerScoreRow } from '@/entities/auction-ledger/utils/ledger-result';
import type { Temporal } from '@eatbid/domain';

import { closedMonths, comparedRows } from '@/entities/auction-ledger/utils/ledger-score';

import {
  beforePassTally,
  floorTally,
  mineTally,
  oursTally,
  type BeforePassTally,
  type Ratio,
  type WinTally
} from '@/app/(workspace)/review/_utils/report-numbers';
import {
  NO_VALUE_WORD,
  noValueOf,
  rangeTextOf,
  type NoValueReason
} from '@/app/(workspace)/review/_utils/report-period';
import type { TrendMonths } from '@/app/(workspace)/review/_utils/review-search';

export type MonthGap =
  /** 이 사업장이 그달 넣은 공고가 없다. */
  | { readonly kind: 'no-notice' }
  /** 넣은 공고는 있지만 eatbid 값이 하나도 없다. */
  | { readonly kind: 'no-value'; readonly reason: NoValueReason }
  /** eatbid 값은 있었지만 낙찰로 끝난 공고가 없다. 모두 유찰이면 `failed`가 참이다. */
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
  /**
   * 입금 확인 전 달을 이용권 전 값(미리 계산해 둔 값)으로 견준 숫자다. 입금 확인 전 달이 아니거나 견줄 공고가 없으면 null이다. 기간 합계에는
   * 넣지 않는다(#394).
   */
  readonly beforePass: BeforePassTally | null;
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

/** 입금 확인 전 달을 미리 계산해 둔 값으로 견줄 때 그 달 아래에 쓰는 말이다. 그림·표·범례가 같은 말을 쓴다. */
export const BEFORE_PASS_WORD = '이용권 전';

/** 끊긴 달의 까닭을 화면 말로 옮긴다. 그림과 표가 같은 말을 쓴다. */
export function gapText(gap: MonthGap): string {
  if (gap.kind === 'no-notice') return '공고 없음';
  if (gap.kind === 'no-value') return NO_VALUE_WORD[gap.reason];
  return gap.failed ? '유찰' : '결과 모름';
}

function gapOf(rows: readonly LedgerScoreRow[]): MonthGap | null {
  if (rows.length === 0) return { kind: 'no-notice' };
  const reason = noValueOf(rows);
  if (reason !== null) return { kind: 'no-value', reason };
  if (comparedRows(rows).length > 0) return null;
  const valued = rows.filter((row) => row.eatbid.state === 'value');
  return { kind: 'no-result', failed: valued.every((row) => row.outcome.state === 'failed') };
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
      mine: mineTally(monthRows),
      ours: oursTally(monthRows),
      gap,
      beforePass:
        gap?.kind === 'no-value' && gap.reason === 'outside-pass'
          ? beforePassTally(monthRows)
          : null,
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
