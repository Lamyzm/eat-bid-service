/**
 * @module 책임: 성적 화면의 도움말 한 곳을 그린다. eatbid 값이 그달이 시작되기 전에 계산해 둔 값이라는 뜻은 화면마다 쓰지 않고 여기에만
 * 둔다(ui-words.md `그달 전에 계산해 둔 값` 줄).
 */
export function ReviewHelp() {
  return (
    <details data-slot='review-help' className='rounded-panel bg-card px-7 py-4'>
      <summary className='w-fit cursor-pointer text-body font-bold'>도움말</summary>
      <ul className='mt-3 grid list-disc gap-1.5 pl-5 text-body text-ink-2'>
        <li>eatbid 값은 그달이 시작되기 전에 계산해 둔 값이에요. 결과를 보고 고치지 않아요.</li>
        <li>낙찰 수는 eatbid 값이 있고 낙찰로 끝난 공고에서 세요. 결과 화면과 같은 수예요.</li>
        <li>하한 위 비율과 낙찰 비율에는 유찰과 결과 모름 공고를 넣지 않아요.</li>
      </ul>
    </details>
  );
}
