/** @module 책임: 설치 안내의 한 문장을 그린다. `**…**`로 감싼 조각은 화면에서 찾을 단추 이름이라 굵게 둔다. */
export function StepSentence({ text }: { readonly text: string }) {
  // 감싼 조각은 홀수 자리에 온다. 같은 글의 고정 순서라 자리가 곧 정체성이다.
  return text
    .split('**')
    .map((part, index) => (index % 2 === 1 ? <strong key={index}>{part}</strong> : part));
}
