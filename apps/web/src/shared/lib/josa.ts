/**
 * @module 책임: 업체·학교·기관처럼 데이터로 들어오는 이름 뒤 조사를 붙이는 유일한 자리다. 받침 판별은 es-hangul이 하고, 이 파일 밖에서
 * es-hangul을 import하면 `lint:web-boundaries`가 막는다(ADR 0129 결정 5). 화면은 받침을 손으로 가리지 않는다.
 */
import { josa, numberToHangul } from 'es-hangul';

/** es-hangul이 고를 수 있는 조사 쌍(`은/는`·`이/가`·`을/를`·`와/과`·`으로/로` …). */
export type JosaForm = Parameters<typeof josa>[1];

const TRAILING_DIGITS = /(\d+)$/;

/**
 * 조사를 고를 때 볼 낱말이다. es-hangul은 숫자로 끝나는 낱말을 받침 없음으로 보아 `3는`이 된다. 숫자는 읽는 소리(삼·십·천)에 받침이
 * 달라지므로 끝 숫자를 es-hangul의 `numberToHangul`로 읽은 소리를 넘긴다. 안전한 정수를 넘는 긴 숫자는 이름에 없어 읽지 않는다.
 */
function pronouncedTail(name: string): string {
  const digits = TRAILING_DIGITS.exec(name)?.[1];
  if (digits === undefined) return name;
  const value = Number(digits);
  if (!Number.isSafeInteger(value)) return name;
  return numberToHangul(value);
}

/**
 * 이름 뒤에 붙일 조사만 돌려준다. 이름을 굵게 그리고 조사는 보통 굵기로 잇는 자리에서 쓴다.
 * 영문 대문자 약칭(`CJ`)은 es-hangul이 글자 이름(제이)으로 읽고, 소문자가 섞인 영문은 받침 없음으로 본다.
 */
export function pickJosa(name: string, form: JosaForm): string {
  const tail = pronouncedTail(name);
  return josa(tail, form).slice(tail.length);
}

/** 이름과 조사를 이어 돌려준다: `withJosa('청솔푸드', '은/는')` → `청솔푸드는`. */
export function withJosa(name: string, form: JosaForm): string {
  return `${name}${pickJosa(name, form)}`;
}
