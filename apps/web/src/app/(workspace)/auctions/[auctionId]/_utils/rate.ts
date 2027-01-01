/**
 * @module 책임: 기초금액 대비 % 하나를 글과 그림 좌표로 함께 갖는 값의 꼴과 그 글자를 정한다. 글자와 차이는 서버가 준 십진 글에서만 만들고, 숫자는 점의 자리와
 * 앞뒤를 견줄 때만 쓴다(AGENTS 15). 끝자리를 버릴지는 값을 만든 곳이 정하므로, 같은 값이 칸, 표, 그림에서 다르게 보이지 않는다.
 */
import {
  formatBidValuePercent,
  formatPercentPointDelta,
  formatValuePercent,
  withoutPercent
} from '@/shared/lib/number-format';

import { differenceOf } from './decimal';

export interface Rate {
  readonly text: string;
  readonly at: number;
  /** 소수 셋째 자리에서 버려 보인다. 없으면 반올림한다. */
  readonly cut?: true;
}

export function rateOf(text: string): Rate {
  return { text, at: Number(text) };
}

/** eatbid 값과, 그 곁에 서는 개찰 전의 넣은 값이다. 홈과 확장, eaT의 투찰률처럼 셋째 자리에서 버린다(#1058). */
export function cutRateOf(text: string): Rate {
  return { ...rateOf(text), cut: true };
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

export function ratePercent({ text, cut }: Rate): string {
  return cut === true ? formatBidValuePercent(text) : formatValuePercent(text);
}

/** 열이 좁은 표는 % 글자를 뗀다. 단위는 줄 이름이나 설명이 말한다. */
export function rateDigits(rate: Rate): string {
  return withoutPercent(ratePercent(rate));
}
