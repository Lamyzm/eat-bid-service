/**
 * @module 책임: `놓쳤지만 eatbid면 낙찰` 칸의 갈래와 달마다 막대, 값 방식 표의 줄(이름·설명·숫자)을 정한다. 방식마다 값이 있던 공고가 달라 줄마다 견준
 * 공고 수를 함께 낸다. `eatbid 추천`은 달마다 고른 방식의 값이라 기본 칸과 같은 숫자다.
 */
import {
  VALUE_METHODS,
  type MyValueMethodWinsV1Response,
  type ValueMethod
} from '@eatbid/contracts/api/v1/me';
import type { MyHomeReplayFiguresWire, MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { formatCount, formatEokWon } from '@/shared/lib/number-format';

import { monthNumber } from '@/app/(workspace)/home/_utils/kst-text';

export type ReplayFigures = MyHomeReplayFiguresWire;
type ReplayWins = Extract<MyHomeV2Response['replayWins'], { kind: 'counted' }>;

export type MissedView =
  | { readonly kind: 'no-business' }
  | { readonly kind: 'no-entries' }
  | { readonly kind: 'counted'; readonly wins: ReplayWins };

export function missedView(home: MyHomeV2Response): MissedView {
  if (home.businesses.length === 0) return { kind: 'no-business' };
  return home.replayWins.kind === 'counted'
    ? { kind: 'counted', wins: home.replayWins }
    : { kind: 'no-entries' };
}

export interface MonthBar {
  readonly month: string;
  readonly label: string;
  readonly count: number;
  /** 가장 큰 달을 1로 본 높이다. */
  readonly share: number;
}

/** 기본 칸의 달마다 막대다. */
export function missedMonthBars(wins: ReplayWins): readonly MonthBar[] {
  const most = Math.max(1, ...wins.months.map((entry) => entry.figures.replayWonMissed));
  return wins.months.map(({ month, figures }) => ({
    month,
    label: String(monthNumber(month)),
    count: figures.replayWonMissed,
    share: figures.replayWonMissed / most
  }));
}

export interface MethodCopy {
  readonly name: string;
  readonly note: string;
}

/** 방식의 이름과 한 줄 설명이다. `K2`·`B0`·`V6`는 공고 상세 `eatbid 추천`에서 쓰는 이름과 같다. */
export const METHOD_COPY: Readonly<Record<ValueMethod, MethodCopy>> = {
  selected: { name: 'eatbid 추천', note: '달마다 고른 방식' },
  k2: { name: 'eatbid K2', note: '신경망이 공고마다 고른 값' },
  b0: { name: 'eatbid B0', note: '지난 석 달 기록으로 정한 값' },
  v6: { name: 'eatbid V6', note: '금액과 참여 수로 나눠 정한 값' }
};

export interface MethodRow extends MethodCopy {
  /** 내가 실제로 넣은 값의 줄은 고를 수 없어 null이다. */
  readonly method: ValueMethod | null;
  readonly won: string;
  /** 낙찰받지 못한 공고 가운데 그 값이면 낙찰이던 수다. 실제 결과 줄에는 없다. */
  readonly wonMissed: string | null;
  readonly amount: string;
  readonly compared: string;
}

function methodRow(method: ValueMethod, figures: ReplayFigures): MethodRow {
  return {
    ...METHOD_COPY[method],
    method,
    won: formatCount(figures.replayWon),
    wonMissed: formatCount(figures.replayWonMissed),
    amount: formatEokWon(figures.replayAmount.amount),
    compared: formatCount(figures.compared)
  };
}

export function figuresOf(
  response: MyValueMethodWinsV1Response,
  method: ValueMethod
): MyValueMethodWinsV1Response['methods'][number] {
  const row = response.methods.find((entry) => entry.method === method);
  // 응답은 늘 네 방식을 싣는다(계약 `length(4)`). 빠졌으면 0으로 메우지 않고 계약 위반으로 드러낸다.
  if (row === undefined) throw new RangeError(`값 방식이 응답에 없다: ${method}`);
  return row;
}

function actualRow(figures: ReplayFigures): MethodRow {
  return {
    name: '내가 넣은 값',
    note: '실제 결과',
    method: null,
    won: formatCount(figures.won),
    wonMissed: null,
    amount: formatEokWon(figures.wonAmount.amount),
    compared: formatCount(figures.compared)
  };
}

export function methodRows(response: MyValueMethodWinsV1Response): readonly MethodRow[] {
  return [
    actualRow(figuresOf(response, 'selected').figures),
    ...response.methods.map((entry) => methodRow(entry.method, entry.figures))
  ];
}

/** 방식 표를 읽는 동안 자리만 잡는 줄이다. 화면에 보이지 않으며, 줄 수와 글 길이가 다 읽은 표와 같아 위의 막대가 움직이지 않는다. */
export function placeholderRows(figures: ReplayFigures): readonly MethodRow[] {
  return [actualRow(figures), ...VALUE_METHODS.map((method) => methodRow(method, figures))];
}

export interface PairBar {
  readonly month: string;
  readonly label: string;
  readonly mine: { readonly count: number; readonly share: number };
  readonly method: { readonly count: number; readonly share: number };
}

/** 짝 막대의 숫자가 가장 길면 몇 자리인가다. 자리 폭과 함께 숫자를 막대 위에 나란히 둘지 두 줄로 쌓을지를 정한다(`missed.css`). */
export function pairDigits(bars: readonly PairBar[]): 1 | 2 | 3 {
  const most = Math.max(0, ...bars.flatMap(({ mine, method }) => [mine.count, method.count]));
  return most >= 100 ? 3 : most >= 10 ? 2 : 1;
}

/** 펼친 칸의 달마다 짝 막대다: 내 낙찰과 그 방식 값이면 낙찰. 두 막대가 같은 눈금을 쓴다. */
export function pairBars(
  months: MyValueMethodWinsV1Response['methods'][number]['months']
): readonly PairBar[] {
  const most = Math.max(1, ...months.flatMap(({ figures }) => [figures.won, figures.replayWon]));
  return months.map(({ month, figures }) => ({
    month,
    label: `${monthNumber(month)}월`,
    mine: { count: figures.won, share: figures.won / most },
    method: { count: figures.replayWon, share: figures.replayWon / most }
  }));
}
