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
  /** 명단에서 읽은 값이면 서버가 낸 하한미달 판정이다. */
  readonly low?: boolean;
}

export function rateOf(text: string): Rate {
  return { text, at: Number(text) };
}

/** 명단에 적힌 투찰이다. 서버가 하한을 모르거나 판정을 주지 않았으면 판정이 없다. */
export function bidRateOf(text: string, belowFloor: boolean | null | undefined): Rate {
  return typeof belowFloor === 'boolean' ? { ...rateOf(text), low: belowFloor } : rateOf(text);
}

/**
 * 하한미달인가다. 명단의 투찰은 서버의 판정을 쓴다. 하한에 몇 원 모자란 투찰은 %가 하한과 같아져 여기서 견주면 하한 이상이 된다. 판정이 없는 값(eatbid 값,
 * 판정을 싣지 않는 옛 서버의 명단)은 %로 견준다.
 */
export function isLow(rate: Rate, floor: Rate | null): boolean {
  return floor !== null && (rate.low ?? rate.at < floor.at);
}

/** eatbid 값과, 그 곁에 서는 개찰 전의 넣은 값이다. 홈과 확장, eaT의 투찰률처럼 셋째 자리에서 버린다(#1058). */
export function cutRateOf(text: string): Rate {
  return { ...rateOf(text), cut: true };
}

/** `left − right`(%p)다. */
export function gapOf(left: Rate, right: Rate): Rate {
  return rateOf(differenceOf(left.text, right.text));
}

/** 다른 값인데 셋째 자리에서 0이 되는 차이다. `0.000%p`로 적으면 같은 값으로 읽힌다. */
export const TINY_GAP = '0.001%p 미만';

/** 셋째 자리에서 0이 되는가다. 끝자리까지 같은 두 값도 그렇다. */
export function isTinyGap(gap: Rate): boolean {
  return !/[1-9]/u.test(formatPercentPointDelta(gap.text));
}

/** 부호 없는 %p 크기다. 높고 낮음을 글로 말하는 문장에 쓴다. */
export function gapSize(gap: Rate): string {
  if (gap.at !== 0 && isTinyGap(gap)) return TINY_GAP;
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
