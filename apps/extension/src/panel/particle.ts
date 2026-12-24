/** @module 책임: 사업장 이름 뒤에 붙는 조사 `으로`·`로`를 받침으로 고르는 화면 글 규칙을 소유한다. */
/**
 * `{사업장}으로`·`{사업장}로`의 조사다. 마지막 글자가 받침 있는 한글이면 `으로`(ㄹ 받침은 `로`), 받침 없는 한글이면 `로`다. 영문·숫자로
 * 끝나면 읽는 법을 짐작하지 않고 `(으)로`로 둔다. 끝에 붙은 `(주)`·`(유)` 같은 회사 꼴은 읽지 않으니 건너뛰고,
 * `(바다점)`처럼 읽는 괄호는 그 안의 마지막 글자로 고른다.
 */
export function toParticle(word: string): string {
  const spoken = word.replace(/\s*\([주유합재사]\)$/u, '').replace(/\)$/u, '');
  const code = spoken.charCodeAt(spoken.length - 1) - 0xac00;
  if (Number.isNaN(code) || code < 0 || code > 0xd7a3 - 0xac00) return '(으)로';
  const final = code % 28;
  return final === 0 || final === 8 ? '로' : '으로';
}
