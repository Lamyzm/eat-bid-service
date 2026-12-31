/**
 * @module 책임: 기초금액 대비 % 두 값의 차이를 화면에 적힌 글자끼리 뺀다. 두 값과 차이가 한 화면에 함께 있어, 사장님이 손으로 빼도 같은 숫자가 나와야 한다. 확장의
 * `judge/value-gap.ts`와 같은 규칙이다.
 */
import { compareDecimals } from './decimal-sum';
import { formatPercentPointDelta, formatValuePercent } from './number-format';

/** 다른 값인데 적힌 글은 같을 때의 차이다. `0.000%p`로 적으면 같은 값으로 읽힌다. */
export const TINY_GAP = '0.001%p 미만';

/** 적힌 글을 0.001% 단위 정수로 읽는다(`88.585%` → 88585). */
export function shownMilli(rate: string): bigint {
  return BigInt(formatValuePercent(rate).replace(/\D/gu, ''));
}

/**
 * `left − right`(%p)다. 부호와 단위는 `formatPercentPointDelta`가 붙인다. 글에만 쓴다. 정렬, 하한 위아래 판정과 그림의 자리는 끝자리까지 있는 값으로
 * 정한다. 적힌 글이 같아도 금액은 다를 수 있다.
 */
export function shownGap(left: string, right: string): string {
  const gap = shownMilli(left) - shownMilli(right);
  const negative = gap < BigInt(0);
  const digits = (negative ? -gap : gap).toString().padStart(4, '0');
  return `${negative ? '-' : ''}${digits.slice(0, -3)}.${digits.slice(-3)}`;
}

/** 적힌 차이의 글이다: `+0.012%p`, `−0.310%p`. 0이면 두 값이 끝자리까지 같은지(`same`)에 따라 `0.000%p`와 `0.001%p 미만`으로 나뉜다. */
export function shownGapText(shown: string, same: boolean): string {
  return !same && !/[1-9]/u.test(shown) ? TINY_GAP : formatPercentPointDelta(shown);
}

/** 화면에 적힌 두 값을 뺀 글이다. 적힌 글은 같지만 다른 값이면 `0.001%p 미만`이다. */
export function gapBetween(value: string, base: string): string {
  return shownGapText(shownGap(value, base), compareDecimals(value, base) === 0);
}

/** 부호를 뗀 차이다. 높고 낮음을 글로 말하는 문장에 쓴다. */
export function withoutSign(gapText: string): string {
  return gapText.replace(/^[+\u2212]/u, '');
}
