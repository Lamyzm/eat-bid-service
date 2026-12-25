/** @module 책임: 글자를 클립보드에 넣고 들어갔는지 돌려준다. 막힌 브라우저(권한 거부, 비보안 문맥)에서도 던지지 않아 부르는 화면이 `복사됨`을 거짓으로 말하지 않는다. */

export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
