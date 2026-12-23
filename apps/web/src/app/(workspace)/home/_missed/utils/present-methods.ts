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

import { hasEntered } from '@/app/(workspace)/home/_utils/has-entered';
import { monthNumber, monthTitle } from '@/app/(workspace)/home/_utils/kst-text';

export type ReplayFigures = MyHomeReplayFiguresWire;
type ReplayWins = Extract<MyHomeV2Response['replayWins'], { kind: 'counted' }>;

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

export interface MethodCopy {
  readonly name: string;
  readonly note: string;
}

/** 방식의 이름과 한 줄 설명이다. `K2`·`B0`·`V6`는 공고 상세 `eatbid 추천`에서 쓰는 이름과 같다. */
export const METHOD_COPY: Readonly<Record<ValueMethod, MethodCopy>> = {
  selected: { name: 'eatbid 추천', note: '달마다 고른 방식' },
  k2: { name: 'eatbid K2', note: '신경망이 공고마다 고른 값' },
  b0: { name: 'eatbid B0', note: '지난 석 달 기록으로 정한 값' },
  v6: { name: 'eatbid V6', note: '금액과 참여 수에 맞춰 정한 값' }
};

/** 고른 방식의 값이면 낙찰인 공고 판의 제목이다. 공고를 못 읽었을 때도 같은 제목이 선다. */
export function wouldWinTitle(method: ValueMethod): string {
  return `${METHOD_COPY[method].name} 값이면 낙찰인 공고`;
}

/** 펼친 칸의 숫자를 어디서 셌는지다. 값이 있던 공고가 방식마다 달라 고른 방식의 이름과 공고 수를 함께 쓴다. */
export function countedFrom(
  fromMonth: string,
  method: ValueMethod,
  { compared }: Pick<ReplayFigures, 'compared'>
): { readonly full: string; readonly short: string } {
  const since = `${monthTitle(fromMonth)}부터`;
  const basis = `${formatCount(compared)} 기준이에요`;
  return {
    full: `${since} 내가 넣은 공고 중 ${METHOD_COPY[method].name} 값이 있는 ${basis}`,
    short: `${since} 내가 넣은 공고 ${basis}`
  };
}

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

/** 펼친 칸 왼쪽이 보일 숫자다. 이름과 숫자는 늘 같은 방식의 것이다. */
export interface ShownFigures {
  readonly method: ValueMethod;
  readonly fromMonth: string;
  readonly figures: ReplayFigures;
  readonly months: ReplayWins['months'];
}

/** 방식 숫자가 없는 동안에는 홈이 이미 센 숫자를 보인다. 그것은 `eatbid 추천`의 숫자라 무엇을 골랐든 그 이름으로 낸다. */
export function shownFigures(
  wins: ReplayWins,
  response: MyValueMethodWinsV1Response | null,
  method: ValueMethod
): ShownFigures {
  if (response === null)
    return {
      method: 'selected',
      fromMonth: wins.fromMonth,
      figures: wins.figures,
      months: wins.months
    };
  const { figures, months } = figuresOf(response, method);
  return { method, fromMonth: response.fromMonth, figures, months };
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

/** 막대에 적을 건수가 가장 길면 몇 자리인가다. 자리 폭과 함께 숫자를 어떻게 적을지 정한다(`missed.css`·`missed-face.css`). */
export function widestDigits(counts: readonly number[]): 1 | 2 | 3 {
  const most = Math.max(0, ...counts);
  if (most >= 100) return 3;
  return most >= 10 ? 2 : 1;
}

/** 짝 막대는 이 자릿수와 폭으로 숫자를 막대 위에 나란히 둘지 두 줄로 쌓을지 정한다. */
export function pairDigits(bars: readonly PairBar[]): 1 | 2 | 3 {
  return widestDigits(bars.flatMap(({ mine, method }) => [mine.count, method.count]));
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
