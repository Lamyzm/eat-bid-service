/** @module 책임: 사업장 이름 뒤에 붙는 조사 `으로`·`로`를 고른다. 받침은 es-hangul이 읽고, 여기서는 이름 끝의 괄호·숫자·영문을 읽을 꼴로 바꿔 넘기기만 한다. */
import { josa, numberToHangul } from 'es-hangul';

/** 이름의 끝소리다. 닫는 괄호는 걷고 그 안 끝 글자로, 숫자는 읽은 소리로, 영문은 글자 이름으로 읽는다. 사이트의 조사 규칙과 같다. */
function pronouncedTail(name: string): string {
  const trimmed = name.replace(/[\s)\]]+$/u, '');
  const digits = Number(/\d+$/u.exec(trimmed)?.[0] ?? Number.NaN);
  if (Number.isSafeInteger(digits)) return numberToHangul(digits);
  return /[A-Za-z]+$/u.exec(trimmed)?.[0].toUpperCase() ?? trimmed;
}

export function toParticle(word: string): string {
  const tail = pronouncedTail(word);
  // 영문 글자 이름은 이름째 붙이는 쪽만 읽는다. 붙인 뒤 이름을 떼어 조사만 남긴다.
  return josa(tail, '으로/로').slice(tail.length);
}
