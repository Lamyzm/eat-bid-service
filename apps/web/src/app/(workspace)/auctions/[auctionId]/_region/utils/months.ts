/**
 * @module 책임: 달마다의 낙찰 분포와 이 학교 낙찰을 같은 달 열로 묶고, 덜 찬 첫 달과 마지막 달의 머리글과 문장을 만든다. 달의 처음과 끝은 서버가 준 날짜를
 * 쓴다.
 */
import type { AnalysisMonthlyV1Response } from '@/api/analysis';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';
import {
  instantMilliseconds,
  kstDateDays,
  kstDateTextOf,
  kstDateTextOfDays,
  kstMonthTextOf
} from '@/shared/lib/instant-clock';

import { rateOf, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import type { DayRange } from './condition';

export interface MonthSpread {
  readonly mean: Rate;
  readonly p10: Rate;
  readonly p25: Rate;
  readonly p50: Rate;
  readonly p75: Rate;
  readonly p90: Rate;
}

export interface MarketMonth {
  /** `2026-11` */
  readonly key: string;
  /** 열 머리다. 덜 찬 달은 `11.20~`, `~11.20`이다. */
  readonly head: string;
  /** 첫 열과 1월에만 적는 해다. */
  readonly year: string | null;
  /** 문장에서 부르는 말이다. `2026년 11월(20일까지)` */
  readonly name: string;
  readonly count: number;
  /** 낙찰이 없는 달에는 없다. */
  readonly spread: MonthSpread | null;
  /** 이 학교 낙찰값이다. 오래된 것부터다. */
  readonly school: readonly Rate[];
}

type MonthWire = Extract<AnalysisMonthlyV1Response, { rateBasis: 'base' }>['months'][number];

function spreadOf({ mean, p10, p25, p50, p75, p90 }: MonthWire['comparison']): MonthSpread | null {
  if (mean === null || p10 === null || p25 === null || p50 === null || p75 === null || p90 === null)
    return null;
  return {
    mean: rateOf(mean.value),
    p10: rateOf(p10.value),
    p25: rateOf(p25.value),
    p50: rateOf(p50.value),
    p75: rateOf(p75.value),
    p90: rateOf(p90.value)
  };
}

function lateStart(from: string): number | null {
  const day = Number(from.slice(8));
  return day > 1 ? day : null;
}

function earlyEnd(through: string): number | null {
  const next = kstDateTextOfDays(kstDateDays(through) + 1);
  return next.slice(0, 7) === through.slice(0, 7) ? Number(through.slice(8)) : null;
}

export function presentMonths(
  response: AnalysisMonthlyV1Response,
  school: readonly Round[]
): readonly MarketMonth[] {
  if (response.rateBasis !== 'base') return [];
  return response.months.map(({ month, from, through, comparison }, index) => {
    const number = Number(month.slice(5));
    const start = lateStart(from);
    const end = earlyEnd(through);
    const part =
      start !== null && end !== null
        ? `(${start}일~${end}일)`
        : start !== null
          ? `(${start}일부터)`
          : end !== null
            ? `(${end}일까지)`
            : '';
    return {
      key: month,
      head:
        start !== null ? `${number}.${start}~` : end !== null ? `~${number}.${end}` : `${number}월`,
      year: index === 0 || number === 1 ? `${month.slice(2, 4)}년` : null,
      name: `${month.slice(0, 4)}년 ${number}월${part}`,
      count: comparison.count,
      spread: spreadOf(comparison),
      school: school.flatMap(({ openedAt, win }) =>
        win !== null && kstMonthTextOf(instantMilliseconds(openedAt)) === month ? [win.rate] : []
      )
    };
  });
}

/** 고른 기간과 하한율에 든 이 학교 낙찰이다. 품목은 회차를 물을 때 이미 골랐다. */
export function schoolWins(
  rounds: readonly Round[],
  { from, to }: DayRange,
  floorRate: string
): readonly Round[] {
  return rounds.filter((round) => {
    const day = kstDateTextOf(instantMilliseconds(round.openedAt));
    return (
      round.win !== null &&
      Number(round.floorRate) === Number(floorRate) &&
      day >= from &&
      day <= to
    );
  });
}

export function monthSentence({ name, count, spread }: MarketMonth): string {
  return spread === null
    ? `${name}에는 낙찰이 없어요`
    : `${name} ${formatCount(count)}, 평균 ${formatValuePercent(spread.mean.text)}, 가운데 값 ${formatValuePercent(spread.p50.text)}`;
}
