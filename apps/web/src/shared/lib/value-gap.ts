/**
 * @module 책임: 기초금액 대비 % 두 값의 차이를 화면에 적힌 글자끼리 뺀다. 두 값과 차이가 한 화면에 함께 있어, 사장님이 손으로 빼도 같은 숫자가 나와야 한다. 확장의
 * `judge/value-gap.ts`와 같은 규칙이다.
 */
import { formatValuePercent } from './number-format';

/** 적힌 글을 0.001% 단위 정수로 읽는다(`88.585%` → 88585). */
function shownMilli(rate: string): bigint {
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
