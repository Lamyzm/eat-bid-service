/**
 * @module 책임: 값 방식 집계의 달별 숫자에서 두 낙찰 건수 — 실제, 그 방식의 값이었다면 — 를 달마다 짝으로 세운다. 두 건수는 모두 그 방식의 값이 있어 비교한
 * 공고(`compared`)에서 센 것이다. 홈 `놓쳤지만` 칸과 결과 `eatbid 값이었다면 낙찰` 칸이 같은 막대를 그린다(#1508).
 */
import type { ValueMethodFiguresWire } from '@eatbid/contracts/api/v1/me';

import { formatCount } from '@/shared/lib/number-format';

export interface PairSide {
  readonly count: number;
  /** 모든 달의 두 막대를 통틀어 가장 큰 막대를 1로 본 높이다. */
  readonly share: number;
}

export interface MonthPair {
  /** `2026-10` 꼴이다. */
  readonly month: string;
  readonly label: string;
  /** 비교한 공고가 없는 달이면 null이다. `0건`(비교해 보니 하나도 없다)과 다른 말이다. */
  readonly counted: {
    readonly compared: number;
    readonly actual: PairSide;
    readonly replay: PairSide;
  } | null;
}

export type MonthFigures = {
  readonly month: string;
  readonly figures: Pick<ValueMethodFiguresWire, 'compared' | 'won' | 'replayWon'>;
};

export function monthPairs(months: readonly MonthFigures[]): readonly MonthPair[] {
  const most = Math.max(1, ...months.flatMap(({ figures }) => [figures.won, figures.replayWon]));
  const side = (count: number): PairSide => ({ count, share: count / most });
  return months.map(({ month, figures: { compared, won, replayWon } }) => ({
    month,
    label: `${Number(month.slice(5))}월`,
    counted: compared === 0 ? null : { compared, actual: side(won), replay: side(replayWon) }
  }));
}

/** 막대 한 쌍을 읽기 도구가 읽을 말이다. */
export function pairText({ label, counted }: MonthPair): string {
  return counted === null
    ? `${label} 비교한 공고 없음`
    : `${label} 내 낙찰 ${formatCount(counted.actual.count)}, eatbid 값이었다면 ${formatCount(counted.replay.count)}`;
}

/** 막대에 적을 건수가 가장 길면 몇 자리인가다. 막대의 폭과 함께 숫자를 적을지 정한다(`year-pairs.css`). */
export function pairDigits(pairs: readonly MonthPair[]): 1 | 2 | 3 {
  const most = Math.max(
    0,
    ...pairs.flatMap(({ counted }) =>
      counted === null ? [] : [counted.actual.count, counted.replay.count]
    )
  );
  if (most >= 100) return 3;
  return most >= 10 ? 2 : 1;
}
