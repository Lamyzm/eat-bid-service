/**
 * @module 책임: 값 방식 집계의 달별 숫자에서 두 낙찰 건수 — 실제, 그 방식의 값이었다면 — 를 달마다 짝으로 세운다. 두 건수는 모두 그 방식의 값이 있어 비교한
 * 공고(`compared`)에서 센 것이다. 홈 `놓쳤지만` 칸과 결과 `eatbid 값이었다면 낙찰` 칸이 같은 막대를 그린다(#1508).
 */
import type { ValueMethodFiguresWire } from '@eatbid/contracts/api/v1/me';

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
