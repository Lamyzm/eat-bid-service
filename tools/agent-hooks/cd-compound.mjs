/**
 * @module 책임: 셸 명령이 `cd 경로` 뒤에 다른 명령을 잇는 복합 명령인지 판정한다(#351·#361).
 *
 * 앱은 복합 명령 안의 cd에 bypass 모드에서도 승인 창을 띄운다. 병렬 세션은 그 창 앞에서 사람을 기다리며 멈추고, 원격의
 * 사용자는 무해한 sed·git 명령에 승인을 눌러 줄 수 없다. 창이 뜨기 전에 되돌려 고쳐 쓰게 한다. heredoc 본문(커밋 메시지
 * 같은 글)에 든 "cd" 낱말은 명령이 아니므로 보지 않는다.
 */

const HEREDOC = /<<-?\s*(['"]?)\\?([A-Za-z_][\w-]*)\1[^\n]*\n[\s\S]*?\n[ \t]*\2(?=\s|$)/g;
const CD_THEN_MORE = /(?:^|[;&|(\n]|&&|\|\|)\s*cd(?:\s+(?:"[^"]*"|'[^']*'|[^\s;&|]+))?\s*(?:&&|\|\||;|\||\n\s*\S)/;

/** PowerShell이 여러 줄 글을 넘기는 꼴(`@'` … `'@`)이다. */
const HERE_STRING = /@(['"])[ \t]*\r?\n[\s\S]*?\n\1@/g;

/** heredoc과 PowerShell here-string의 본문을 비운다. 여는 줄은 남겨 그 줄의 명령은 계속 읽힌다. */
export function withoutHeredocBodies(command) {
  return command.replace(HERE_STRING, '$1$1').replace(HEREDOC, (match) => match.split('\n')[0]);
}

/**
 * 막을 까닭을 돌려준다. cd 복합 명령이 아니면 null이다.
 * @param {string} command 셸 명령 글
 */
export function cdCompoundReason(command) {
  if (!/\bcd\b/.test(command)) return null;
  return CD_THEN_MORE.test(withoutHeredocBodies(command)) ? 'cd로 폴더를 옮긴 뒤 다른 명령을 잇는 복합 명령이에요' : null;
}
