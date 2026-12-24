/**
 * @module 책임: 기초금액 대비 % 하나를 글과 그림 좌표로 함께 갖는 값의 꼴을 정한다. 글자와 차이는 서버가 준 십진 글에서만 만들고, 숫자는 점의 자리와 앞뒤를 견줄
 * 때만 쓴다(AGENTS 15).
 */
import { formatPercentPointDelta, formatValuePercent } from '@/shared/lib/number-format';

import { differenceOf } from './decimal';

export interface Rate {
  readonly text: string;
  readonly at: number;
}

export function rateOf(text: string): Rate {
  return { text, at: Number(text) };
}

/** `left − right`(%p)다. */
export function gapOf(left: Rate, right: Rate): Rate {
  return rateOf(differenceOf(left.text, right.text));
}

/** 부호 없는 %p 크기다. 높고 낮음을 글로 말하는 문장에 쓴다. */
export function gapSize(gap: Rate): string {
  return formatPercentPointDelta(gap.text).replace(/^[+\u2212]/, '');
}

/** 단위를 뗀 차이다(`+0.595`). 단위는 축과 머리글이 말한다. */
export function gapDigits(gap: Rate): string {
  return formatPercentPointDelta(gap.text).replace('%p', '');
}

/** 열이 좁은 표는 % 글자를 뗀다. 단위는 줄 이름이나 설명이 말한다. */
export function rateDigits(rate: Rate): string {
  return formatValuePercent(rate.text).replace('%', '');
}
