/** @module 책임: 도움말 글에서 단추 이름 표시(`**…**`)를 뺀다. 차례와 메타데이터처럼 표시를 그릴 수 없는 자리가 쓴다. */
export function plainText(text: string): string {
  return text.replaceAll('**', '');
}
