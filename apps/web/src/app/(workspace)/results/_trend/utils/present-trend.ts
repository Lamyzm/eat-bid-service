/** @module 책임: `월별 낙찰` 칸의 막대 — 달마다 실제 낙찰과 가장 많은 달을 1로 본 높이 — 를 기간 집계에서 옮긴다. */
import type { MyResultPeriodsV1Response } from '@eatbid/contracts/api/v1/me';

import { monthNumber } from '@/app/(workspace)/results/_utils/kst-text';

export interface MonthWins {
  readonly month: string;
  /** 막대 아래의 달 숫자다. */
  readonly label: string;
  readonly count: number;
  readonly share: number;
}

export type TrendView =
  | { readonly kind: 'empty' }
  | {
      readonly kind: 'counted';
      readonly won: number;
      readonly fromMonth: string;
      readonly months: readonly MonthWins[];
    };

export function trendView({ total, months }: MyResultPeriodsV1Response): TrendView {
  if (total.figures.entered === 0) return { kind: 'empty' };
  const most = Math.max(1, ...months.map(({ figures }) => figures.won));
  return {
    kind: 'counted',
    won: total.figures.won,
    fromMonth: total.fromMonth,
    months: months.map(({ month, figures }) => ({
      month,
      label: String(monthNumber(month)),
      count: figures.won,
      share: figures.won / most
    }))
  };
}
