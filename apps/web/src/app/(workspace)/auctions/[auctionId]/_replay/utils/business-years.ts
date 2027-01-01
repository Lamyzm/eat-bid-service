/** @module 책임: 내 사업장마다의 최근 1년을 표의 줄로 만든다. 달을 골랐으면 그달의 수다. 두 낙찰 수는 같은 공고에서 센 것이라 빼면 차이가 된다. */
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { monthTitle } from '@/shared/lib/kst-text';
import { formatCount } from '@/shared/lib/number-format';

import { monthOf, type YearWins } from './year-wins';

export interface BusinessYearRow {
  readonly businessId: string;
  readonly name: string;
  /** 비교한 공고가 없으면 null이다. `0건`(비교해 보니 하나도 없다)과 다른 말이다. */
  readonly counted: BusinessCount | 'waiting' | null;
}

export interface BusinessCount {
  readonly compared: string;
  readonly won: string;
  readonly replayWon: string;
  /** `+5건`, `−3건`, `0건`이다. */
  readonly gap: string;
}

function gapText(gap: number): string {
  const sign = gap > 0 ? '+' : gap < 0 ? '−' : '';
  return `${sign}${formatCount(Math.abs(gap))}`;
}

/** @param years 사업장 차례와 같고, 아직 받지 못한 곳은 null이다. @param month 고른 달이다. 고르지 않았으면 null이다. */
export function businessYearRows(
  businesses: readonly OwnBusiness[],
  years: readonly (YearWins | null)[],
  month: string | null
): readonly BusinessYearRow[] {
  return businesses.map(({ businessId, name }, index) => {
    const year = years[index] ?? null;
    if (year === null) return { businessId, name, counted: 'waiting' };
    const figures = month === null ? year.figures : monthOf(year, month)?.figures;
    if (figures === undefined || figures.compared === 0) return { businessId, name, counted: null };
    const { compared, won, replayWon } = figures;
    return {
      businessId,
      name,
      counted: {
        compared: formatCount(compared),
        won: formatCount(won),
        replayWon: formatCount(replayWon),
        gap: gapText(replayWon - won)
      }
    };
  });
}

export function businessesTitle(month: string | null): string {
  return month === null ? '사업장마다 최근 1년' : `사업장마다 ${monthTitle(month)}`;
}
