/** @module 책임: 단계 글의 `**단추 이름**`을 화면에서 찾을 단추 모양으로 그린다(#1633). 이름과 그 뒤의 조사는 줄이 바뀌어도 떨어지지 않는다. */

const NAME = /(\*\*[^*]+\*\*[^\s*]*)/;

export function ManualWords({ text }: { readonly text: string }) {
  // 쪼갠 조각은 같은 글의 고정 순서라 자리가 곧 정체성이다.
  return text.split(NAME).map((piece, index) => {
    if (!piece.startsWith('**')) return piece;
    const [, name, after] = piece.split('**');
    return (
      <span key={index} data-slot='manual-name'>
        <b>{name}</b>
        {after}
      </span>
    );
  });
}
