/**
 * @module 책임: 기초금액 대비 % 하나를 화면의 글(셋째 자리), 그 글끼리 뺄 때 쓰는 정수, 그림의 자리를 셈할 때 쓰는 수로 함께 갖는다. 글과 차이가 서로 어긋나지
 * 않게 한곳에서 만든다.
 */
import { formatValuePercent } from '@/shared/lib/number-format';
import { shownMilli } from '@/shared/lib/value-gap';

export interface BasePercent {
  /** 화면에 적는 글이다(`90.460%`). */
  readonly text: string;
  /** 적은 글의 0.001%p 단위 정수다. 차이 글은 이 수끼리 뺀다. */
  readonly shownMilli: number;
  /** 기초금액 대비 %다. 그림에서 자리를 잡는 데만 쓴다. */
  readonly percent: number;
}

export const MILLI_PER_POINT = 1000;

/** 적은 글끼리 뺀 거리다(`0.150%p`). 셋째 자리까지 같으면 null이다. */
export function pointsApart(left: BasePercent, right: BasePercent): string | null {
  const milli = Math.abs(left.shownMilli - right.shownMilli);
  return milli === 0 ? null : `${(milli / MILLI_PER_POINT).toFixed(3)}%p`;
}

export function basePercent(rate: string): BasePercent {
  return {
    text: formatValuePercent(rate),
    shownMilli: Number(shownMilli(rate)),
    percent: Number(rate)
  };
}
