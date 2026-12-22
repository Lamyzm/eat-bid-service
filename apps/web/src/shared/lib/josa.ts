/**
 * @module 책임: 업체·학교·기관처럼 데이터로 들어오는 이름 뒤 조사를 붙이는 유일한 자리다. 받침 판별은 es-hangul이 하고, 이 파일 밖에서
 * es-hangul을 import하면 `lint:web-boundaries`가 막는다(ADR 0129 결정 5). 화면은 받침을 손으로 가리지 않는다.
 */
import { josa, numberToHangul } from 'es-hangul';

/** es-hangul이 고를 수 있는 조사 쌍(`은/는`·`이/가`·`을/를`·`와/과`·`으로/로` …). */
export type JosaForm = Parameters<typeof josa>[1];

const CLOSING_BRACKETS = /[\s)\]}」』]+$/u;
const TRAILING_DIGITS = /\d+$/u;
const TRAILING_LATIN = /[A-Za-z]+$/u;

/**
 * 조사를 고를 때 es-hangul에 넘길 끝소리 낱말이다. es-hangul은 한글 끝 글자의 받침과, 영문 대문자로만 된 낱말의 끝 글자 이름(`SM` → 엠)을
 * 읽는다. 업체 이름은 한글 뒤에 영문·숫자·괄호가 붙으므로 끝 묶음만 떼어 es-hangul이 읽을 꼴로 넘긴다.
 * - 끝의 닫는 괄호는 걷고 그 안 끝 글자로 읽는다(`오뚜기축산(합)` → 합).
 * - 끝 숫자는 es-hangul `numberToHangul`이 읽은 소리로 넘긴다(`푸드3` → 삼, `1000` → 천). 안전한 정수를 넘는 긴 숫자는 이름에 없어 읽지 않는다.
 * - 끝 영문은 대문자로 바꿔 넘겨 끝 글자 이름으로 읽게 한다(`한빛SM` → 엠, `Farm` → 엠, `Food` → 디).
 */
function pronouncedTail(name: string): string {
  const trimmed = name.replace(CLOSING_BRACKETS, '');
  const digits = TRAILING_DIGITS.exec(trimmed)?.[0];
  if (digits !== undefined) {
    const value = Number(digits);
    return Number.isSafeInteger(value) ? numberToHangul(value) : trimmed;
  }
  const latin = TRAILING_LATIN.exec(trimmed)?.[0];
  if (latin !== undefined) return latin.toUpperCase();
  return trimmed;
}

/** 이름 뒤에 붙일 조사만 돌려준다. 이름을 굵게 그리고 조사는 보통 굵기로 잇는 자리에서 쓴다. */
export function pickJosa(name: string, form: JosaForm): string {
  const tail = pronouncedTail(name);
  return josa(tail, form).slice(tail.length);
}

/** 이름과 조사를 이어 돌려준다: `withJosa('청솔푸드', '은/는')` → `청솔푸드는`. */
export function withJosa(name: string, form: JosaForm): string {
  return `${name}${pickJosa(name, form)}`;
}
