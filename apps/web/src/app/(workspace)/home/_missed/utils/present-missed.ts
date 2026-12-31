/**
 * @module 책임: `eatbid 값이었다면 낙찰` 칸의 갈래와, 접은 칸과 펼친 칸이 함께 쓰는 글과 자릿수를 정한다. 숫자는 모두 홈이 센 `eatbid 추천`(달마다 고른 방식의
 * 값)의 것이라 두 모습이 같은 수를 말한다.
 */
import type { MyHomeReplayFiguresWire, MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import type { MonthPair } from '@/entities/value-method/utils/month-pairs';
import { formatCount } from '@/shared/lib/number-format';

import { hasEntered } from '@/app/(workspace)/home/_utils/has-entered';
import { monthTitle } from '@/app/(workspace)/home/_utils/kst-text';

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

/** 두 숫자를 어디서 셌는지다. 넣은 공고 가운데 eatbid 값이 있던 공고만 견주므로 `비교한 공고`라 부른다. @param month 보고 있는 달(`2026-03`)이다. 한 해를 보면 null이다. */
export function periodText(month: string | null, { compared }: ReplayFigures): string {
  return `${month === null ? '최근 1년' : monthTitle(month)}, 비교한 공고 ${formatCount(compared)} 기준`;
}

/** 막대 한 쌍을 읽기 도구가 읽을 말이다. */
export function pairText({ label, counted }: MonthPair): string {
  return counted === null
    ? `${label} 비교한 공고 없음`
    : `${label} 내 낙찰 ${formatCount(counted.actual.count)}, eatbid 값 ${formatCount(counted.replay.count)}`;
}

/**
 * 달을 짚는 것은 움직이는 마우스뿐이다. 손가락은 누른 일만 남기고, 손을 뗀 뒤에 짚은 달이 남지 않게 한다. `onPointerMove`에 건다. 칸이 펼쳐지며 멈춘 마우스 밑으로 들어온
 * 달에도 `pointerenter`는 일어나, 방금 누른 달 대신 그 달의 숫자가 보인다. 견준 공고가 없는 달은 짚어도 고르지 않은 것과 같다.
 */
export function pointByMouse(
  { month, counted }: MonthPair,
  onPoint: (month: string | null) => void
) {
  return ({ pointerType }: { readonly pointerType: string }) => {
    if (pointerType === 'mouse') onPoint(counted === null ? null : month);
  };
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
