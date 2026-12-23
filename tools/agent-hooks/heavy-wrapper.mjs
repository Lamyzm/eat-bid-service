/**
 * @module 책임: 잠금 감싸개에 따옴표로 통째로 넘긴 명령(`pnpm heavy -- "<명령 전체>"`)의 따옴표를 벗긴다(#1283).
 *
 * 감싸개는 그 글을 셸 명령으로 실행한다. 배포와 운영 명령을 판정하는 쪽은 따옴표 안을 글로 보고 지나가므로, 벗기지 않으면
 * 감싸기만 해도 확인을 건너뛴다.
 */

/** 감싸개의 옵션은 명령보다 앞에만 온다(tools/dev/heavy.mjs의 `parseHeavyArguments`). */
const WRAPPED = /(\bheavy(?:\.mjs)?["']?(?:\s+--wait\s+\S+|\s+--(?=\s))*\s+)(?:"((?:[^"\\]|\\.)*)"|'([^']*)')/g;

/**
 * 판정할 글을 돌려준다. 원문과, 감싼 것이 있으면 따옴표를 벗긴 글이다. 벗기면 뒤의 따옴표 짝이 어긋나 다른 명령이 글로 읽힐 수
 * 있다. 그래서 벗긴 글로 바꾸지 않고 원문에 더한다 — 원문에서 잡던 것은 하나도 빠지지 않는다.
 * @param {string} command 셸 명령 글
 * @returns {string[]}
 */
export function commandReadings(command) {
  const unwrapped = command.replace(WRAPPED, (_match, head, double, single) => `${head}${single ?? double.replace(/\\(["\\$`])/g, '$1')}`);
  return unwrapped === command ? [command] : [command, unwrapped];
}
