/**
 * @module 책임: 공고 상세 그림 위에 붙는 번호 표지(1·2·3)와, 넓은 창에서는 옆 목록이 맡는 짧은 이름을 좁은 창에서 표지 옆에 붙인다.
 */
export function PointBadge({ n, caption }: { readonly n: number; readonly caption: string }) {
  return (
    <span className='flex items-center gap-2'>
      <span className='flex size-7 shrink-0 items-center justify-center rounded-full bg-brand text-label font-extrabold text-on-brand'>
        {n}
      </span>
      <span className='text-label font-bold text-brand-strong xl:hidden'>{caption}</span>
    </span>
  );
}
