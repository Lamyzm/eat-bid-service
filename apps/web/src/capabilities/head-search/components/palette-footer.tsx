/** @module 책임: 머리 검색 팔레트 바닥 줄(글쇠 안내와 센 공고의 기준 문장)을 넓은 폭에서 그린다(#321). */
import { Kbd } from '@/shared/ui/kbd';

export function PaletteFooter({ note }: { readonly note: string | null }) {
  // 키 안내는 글쇠판이 있는 넓은 폭에만 둔다. 좁은 폭의 조건 안내는 칸 바로 아래에 선다(시안 1e).
  return (
    <div className='flex h-11 shrink-0 items-center gap-4 border-t border-line bg-surface px-5 text-label text-ink-3 max-lg:hidden'>
      <span aria-hidden className='inline-flex items-center gap-1.5'>
        <Kbd>↑</Kbd>
        <Kbd>↓</Kbd> 이동
      </span>
      <span aria-hidden className='inline-flex items-center gap-1.5'>
        <Kbd>Enter</Kbd> 열기
      </span>
      <span aria-hidden className='inline-flex items-center gap-1.5'>
        <Kbd>Esc</Kbd> 닫기
      </span>
      {note === null ? null : <span className='ms-auto'>{note}</span>}
    </div>
  );
}
