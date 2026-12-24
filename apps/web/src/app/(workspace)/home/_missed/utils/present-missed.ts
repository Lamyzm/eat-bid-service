/**
 * @module 책임: `놓쳤지만 eatbid면 낙찰` 칸의 갈래와, 기본 칸·펼친 칸의 달마다 막대를 정한다. 숫자는 모두 홈이 센 `eatbid 추천`(달마다 고른 방식의 값)의 것이라
 * 기본 칸과 펼친 칸이 같은 수를 말한다.
 */
import type { MyHomeReplayFiguresWire, MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { hasEntered } from '@/app/(workspace)/home/_utils/has-entered';
import { monthNumber } from '@/app/(workspace)/home/_utils/kst-text';

export type ReplayFigures = MyHomeReplayFiguresWire;
export type ReplayWins = Extract<MyHomeV2Response['replayWins'], { kind: 'counted' }>;

/**
 * 칸의 갈래다. 갈래마다 할 말이 다르다.
 * - `no-business`: 등록한 사업장이 없다.
 * - `no-entries`: 넣은 공고가 없다.
 * - `no-values`: 넣은 공고는 있지만 eatbid 값이 있던 공고가 없다. `0건`(견줘 보니 하나도 없다)과 다른 말이다.
 * - `counted`: 견준 공고가 있다.
 */
export type MissedView =
  | { readonly kind: 'no-business' }
  | { readonly kind: 'no-entries' }
  | { readonly kind: 'no-values' }
  | { readonly kind: 'counted'; readonly wins: ReplayWins };

export function missedView(home: MyHomeV2Response): MissedView {
  if (home.businesses.length === 0) return { kind: 'no-business' };
  if (home.replayWins.kind === 'counted') return { kind: 'counted', wins: home.replayWins };
  return { kind: hasEntered(home) ? 'no-values' : 'no-entries' };
}

export interface MonthBar {
  readonly month: string;
  readonly label: string;
  readonly count: number;
  /** 가장 큰 달을 1로 본 높이다. */
  readonly share: number;
  /** 한 달 걸러 적을 때 남는 달이다. 이번 달부터 거꾸로 세되, 가장 높은 달이 빠질 차례면 그 달을 남기고 양옆을 뺀다. */
  readonly everyOther: boolean;
  /** 둘만 적을 때 남는 달(가장 높은 달과 이번 달)이다. 둘이 두 달 안쪽이면 세 자리 수가 붙으므로 가장 높은 달만 남긴다. */
  readonly landmark: boolean;
}

/** 기본 칸의 달마다 막대다. */
export function missedMonthBars(wins: ReplayWins): readonly MonthBar[] {
  const counts = wins.months.map((entry) => entry.figures.replayWonMissed);
  const most = Math.max(1, ...counts);
  const last = counts.length - 1;
  const peak = counts.lastIndexOf(most);
  return wins.months.map(({ month, figures }, index) => ({
    month,
    label: String(monthNumber(month)),
    count: figures.replayWonMissed,
    share: figures.replayWonMissed / most,
    everyOther: index === peak || ((last - index) % 2 === 0 && Math.abs(index - peak) > 1),
    landmark: index === peak || (index === last && last - peak > 2)
  }));
}

/** 펼친 칸이 부르는 우리 값의 이름이다. 공고 상세의 이름과 같다. */
export const EATBID_NAME = 'eatbid 추천';
/** 공고 목록이 비었거나 못 읽었을 때 판에 서는 제목이다. 공고가 있으면 고른 학교 이름이 제목이다. */
export const WOULD_WIN_TITLE = `${EATBID_NAME} 값이면 낙찰인 공고`;

interface PairSide {
  readonly count: number;
  /** 두 막대를 통틀어 가장 큰 달을 1로 본 높이다. */
  readonly share: number;
}

export interface PairBar {
  readonly month: string;
  readonly label: string;
  readonly mine: PairSide;
  readonly eatbid: PairSide;
}

/** 막대에 적을 건수가 가장 길면 몇 자리인가다. 자리 폭과 함께 숫자를 적을지 정한다(`missed.css`·`missed-face.css`). */
export function widestDigits(counts: readonly number[]): 1 | 2 | 3 {
  const most = Math.max(0, ...counts);
  if (most >= 100) return 3;
  return most >= 10 ? 2 : 1;
}

export function pairDigits(bars: readonly PairBar[]): 1 | 2 | 3 {
  return widestDigits(bars.flatMap(({ mine, eatbid }) => [mine.count, eatbid.count]));
}

/** 펼친 칸의 달마다 짝 막대다: 내 낙찰과 eatbid 추천이면 낙찰. 두 막대가 같은 눈금을 쓴다. */
export function pairBars(months: ReplayWins['months']): readonly PairBar[] {
  const most = Math.max(1, ...months.flatMap(({ figures }) => [figures.won, figures.replayWon]));
  return months.map(({ month, figures }) => ({
    month,
    label: `${monthNumber(month)}월`,
    mine: { count: figures.won, share: figures.won / most },
    eatbid: { count: figures.replayWon, share: figures.replayWon / most }
  }));
}
