/**
 * @module 책임: 기초금액 대비 % 하나를 글과 그림 좌표로 함께 갖는 값의 꼴과 그 글자를 정한다. 글자와 차이는 서버가 준 십진 글에서만 만들고, 숫자는 점의 자리와
 * 앞뒤를 견줄 때만 쓴다(AGENTS 15).
 */
import { formatValuePercent, withoutPercent } from '@/shared/lib/number-format';
import { withJosa } from '@/shared/lib/josa';
import { shownGap, shownGapText, TINY_GAP, withoutSign } from '@/shared/lib/value-gap';

import { differenceOf } from './decimal';

export interface Rate {
  readonly text: string;
  readonly at: number;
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

/** `left − right`(%p)다. 글은 화면에 적힌 두 값을 뺀 것이고, 점의 자리와 높고 낮음은 끝자리까지 뺀 것이다. */
export function gapOf(left: Rate, right: Rate): Rate {
  return {
    text: shownGap(left.text, right.text),
    at: Number(differenceOf(left.text, right.text))
  };
}

/** 부호가 붙은 차이의 글이다(`+0.013%p`). 적힌 글은 같지만 다른 값이면 `0.001%p 미만`이다. */
export function gapSigned(gap: Rate): string {
  return shownGapText(gap.text, gap.at === 0);
}

/** 부호를 뗀 차이의 글이다. 어느 쪽이 큰지 이미 아는 자리에 쓴다. */
export function gapSize(gap: Rate): string {
  return withoutSign(gapSigned(gap));
}

/** 견준 값과의 차이를 말한다: `낙찰값보다 0.200%p 낮은 값`, `낙찰값과 같은 값`, `낙찰값과 차이 0.001%p 미만`. */
export function gapPhrase(subject: string, gap: Rate): string {
  if (gap.at === 0) return `${withJosa(subject, '와/과')} 같은 값`;
  const size = gapSize(gap);
  if (size === TINY_GAP) return `${withJosa(subject, '와/과')} 차이 ${size}`;
  return `${subject}보다 ${size} ${gap.at < 0 ? '낮은' : '높은'} 값`;
}

/** 단위를 뗀 차이다(`+0.595`). 단위는 축과 머리글이 말한다. 적힌 글은 같지만 다른 값이면 `<0.001`이다. 표의 칸에는 `0.001 미만`이 서지 않는다. */
export function gapDigits(gap: Rate): string {
  const text = gapSigned(gap);
  return text === TINY_GAP ? '<0.001' : text.replace('%p', '');
}

export function ratePercent({ text }: Rate): string {
  return formatValuePercent(text);
}

/** 열이 좁은 표는 % 글자를 뗀다. 단위는 줄 이름이나 설명이 말한다. */
export function rateDigits(rate: Rate): string {
  return withoutPercent(ratePercent(rate));
}
