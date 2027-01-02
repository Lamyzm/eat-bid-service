/** @module 책임: 누른 그 자리에서 클립보드를 잡아 두고, 서버가 준 주소가 온 뒤에 글을 넣는다(#1737). */

/**
 * 복사했으면 true다. 답을 기다린 뒤에 복사하기 시작하면 아이폰은 누른 일과 이어지지 않는다고 보고 거절한다. 글이 오지 않거나 브라우저가 막으면
 * false다.
 */
export async function copyLater(text: Promise<string>): Promise<boolean> {
  try {
    const plain = text.then((value) => new Blob([value], { type: 'text/plain' }));
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': plain })]);
    return true;
  } catch {
    return false;
  }
}
