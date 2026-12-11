/** @module 책임: 도움말 단계 글에서 `**…**`로 감싼 화면 이름(단추·표지)을 굵게 그려, 고객이 화면에서 찾을 글자를 본문과 가른다. */
export function StepText({ text }: { readonly text: string }) {
  // 쪼갠 조각은 짝수 자리가 본문, 홀수 자리가 `**` 안의 화면 이름이다.
  const parts = text.split('**');
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      // oxlint-disable-next-line react/no-array-index-key -- 같은 글을 쪼갠 고정 순서라 자리가 곧 정체성이다.
      <strong key={index} className='font-semibold text-ink-1'>
        {part}
      </strong>
    ) : (
      part
    )
  );
}
