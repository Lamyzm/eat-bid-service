/** @module 책임: 오늘의 결과를 마지막으로 수집한 시각을 제목 줄에 적는다. 자리가 좁으면 시각을 자르지 않고 아래 줄로 내린다. */
export function CollectedAt({ at }: { readonly at: string | null }) {
  if (at === null) return null;
  return (
    <p className='flex flex-wrap gap-x-1 text-control leading-4.5 whitespace-nowrap text-ink-2 tabular-nums'>
      <span>마지막 수집</span>
      <span>{at}</span>
    </p>
  );
}
