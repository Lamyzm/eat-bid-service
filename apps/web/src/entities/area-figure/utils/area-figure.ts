/**
 * @module 책임: 심화 분석 지역 숫자 칸(`value | too-few`)과 지역 이름을 화면 글로 옮긴다 — 낙찰 값 가운데(하한선 위 %p)·보통 참여·하한미달
 * 비율·지역 이름이 세 탭과 지역 상세에서 같은 꼴로 보이게 한 곳에 둔다.
 *
 * 50건 판정은 서버가 union으로 이미 했다(ADR 0121 결정 2). 여기서 `count`를 보고 다시 가르지 않는다.
 */
import type {
  AreaAboveFloorFigure,
  AreaBelowFloorFigure,
  AreaParticipantFigure
} from '@eatbid/contracts/api/v1/analysis';
import { objectParticle } from '@eatbid/state-words';

import {
  formatCount,
  formatPercentPointDelta,
  formatSharePercent
} from '@/shared/lib/number-format';

/** 표본 하한이다. 서버가 판정하고 화면은 `–`의 까닭 글에만 쓴다(계약 `AREA_FIGURE_MIN_SAMPLE`과 같은 값). */
const MIN_SAMPLE = 50;

/** 지역 숫자 칸 한 개다. `–`이면 까닭을 숨은 글로 함께 둔다 — `–`만 읽으면 낭독기가 "줄표"라고만 한다. */
export type AreaFigureText =
  | { readonly kind: 'value'; readonly text: string }
  | { readonly kind: 'empty'; readonly reason: string };

/** `–`의 까닭이다(시안 `하한율 90% 공고가 N건이라 가운데 값을 내지 않아요. 50건부터 내요.`의 꼴). */
export function tooFewReason(count: number, what = '숫자'): string {
  return `공고가 ${formatCount(count)}이라 ${what}${objectParticle(what)} 보여 드리지 않아요. ${MIN_SAMPLE}건부터 보여 드려요.`;
}

/** 낙찰 값 가운데: `+0.036%p`. */
export function aboveFloorText(figure: AreaAboveFloorFigure): AreaFigureText {
  if (figure.kind === 'too-few') return { kind: 'empty', reason: tooFewReason(figure.count) };
  return { kind: 'value', text: formatPercentPointDelta(figure.value.value) };
}

/** 보통 참여(가운데값): `68곳`. 짝수 표본의 `.5`는 정수로 올리지 않고 그대로 둔다 — 가운데값이 정말 그 값이다. */
export function participantsText(figure: AreaParticipantFigure): AreaFigureText {
  if (figure.kind === 'too-few') return { kind: 'empty', reason: tooFewReason(figure.count) };
  return { kind: 'value', text: `${figure.value.replace(/\.0+$/, '')}곳` };
}

/** 1.0 척도 십진 글을 백분율 십진 글로 옮긴다. Number를 거치지 않아 끝자리가 흔들리지 않는다(AGENTS 15). */
export function ratioToPercent(ratio: string): string {
  const match = /^(\d+)(?:\.(\d*))?$/.exec(ratio.trim());
  if (match === null) throw new RangeError(`비율 글이 아니다: ${ratio}`);
  const [, whole = '0', fraction = ''] = match;
  const digits = `${whole}${fraction.padEnd(2, '0')}`;
  const integer = digits.slice(0, whole.length + 2).replace(/^0+(?=\d)/, '');
  const rest = digits.slice(whole.length + 2);
  return rest === '' ? integer : `${integer}.${rest}`;
}

/** 하한미달 비율(투찰 중 몫): `참여 업체 중 45%`. 기초금액 대비 값이 아니라 정수 %이고 10% 아래만 소수 하나다(12-14 결정 6). */
export function belowFloorText(figure: AreaBelowFloorFigure): AreaFigureText {
  if (figure.kind === 'too-few') return { kind: 'empty', reason: tooFewReason(figure.count) };
  return {
    kind: 'value',
    text: `참여 업체 중 ${formatSharePercent(ratioToPercent(figure.value.value))}`
  };
}

/** 낙찰 값 가운데를 답 숫자(32) 꼴로 나눈다: 부호 없는 숫자와 `%p 위`·`%p 아래`. */
export function aboveFloorAnswer(figure: Extract<AreaAboveFloorFigure, { kind: 'value' }>): {
  readonly number: string;
  readonly unit: string;
} {
  const text = formatPercentPointDelta(figure.value.value);
  const below = text.startsWith('−');
  return {
    number: text.replace(/^[+−]/, '').replace(/%p$/, ''),
    unit: below ? '%p 아래' : '%p 위'
  };
}

/**
 * 참가제한지역 라벨(`경남/김해시`, `경남/전체`)을 시도와 지역으로 가른다. 라벨은 관측 글이라 화면 표기에만 쓰고 키로 쓰지 않는다(AGENTS 2).
 * 라벨이 없으면 코드 글로 대신한다 — 이름을 지어내지 않는다.
 */
export interface AreaName {
  readonly sido: string | null;
  /** 시군구 이름(`김해시`)이다. 시도 전체 코드면 null이다. */
  readonly local: string | null;
}

export function splitAreaLabel(label: string | null, code: string): AreaName {
  if (label === null) return { sido: null, local: `지역 ${code}` };
  // 관측 라벨은 `시도/지역` 꼴이다. 옛 라벨처럼 빈칸으로 가른 것도 같은 뜻으로 읽는다.
  const [sido, local] = label.includes('/') ? label.split('/') : label.split(' ');
  if (local === undefined) return { sido: null, local: label };
  return { sido: sido ?? null, local: local === '전체' ? null : local };
}

/** 목록·제목의 지역 이름이다. 시군구 제한은 `김해시 제한`, 시도 전체 제한은 `경남 전체`. */
export function areaTitle(name: AreaName): string {
  if (name.local === null) return `${name.sido ?? ''} 전체`.trim();
  return `${name.local} 제한`;
}

/** 시도를 붙인 긴 이름이다(판 제목): `경남 김해시 제한`. */
export function areaFullTitle(name: AreaName): string {
  if (name.local === null || name.sido === null) return areaTitle(name);
  return `${name.sido} ${name.local} 제한`;
}
