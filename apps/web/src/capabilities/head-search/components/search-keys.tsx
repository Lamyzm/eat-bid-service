/** @module 책임: PC 찾기 판 맨 아래의 글쇠 안내 한 줄(↑↓ 고르기·Enter 열기·Esc 닫기·Ctrl K 검색 열기)을 그린다. 1024 아래는 글쇠가 없어 그리지 않는다. */
import { Kbd as BaseKbd } from '@/shared/ui/kbd';

/** 이 판 안의 글쇠 조각이다. 공유 부품은 그대로 두고 여기서만 바탕과 글자색을 바꾼다. */
function Kbd({ children }: { readonly children: React.ReactNode }) {
  return (
    <BaseKbd className='rounded-focus bg-press text-table font-semibold text-ink-2'>
      {children}
    </BaseKbd>
  );
}

export function SearchKeys() {
  return (
    <div
      aria-hidden
      className='hidden h-10 shrink-0 items-center gap-4 border-t border-line px-5 text-table text-ink-3 lg:flex'
    >
      <span className='inline-flex items-center gap-1'>
        <Kbd>↑</Kbd>
        <Kbd>↓</Kbd>
        고르기
      </span>
      <span className='inline-flex items-center gap-1'>
        <Kbd>Enter</Kbd>
        열기
      </span>
      <span className='inline-flex items-center gap-1'>
        <Kbd>Esc</Kbd>
        닫기
      </span>
      <span className='ms-auto inline-flex items-center gap-1'>
        <Kbd>Ctrl</Kbd>
        <Kbd>K</Kbd>
        검색 열기
      </span>
    </div>
  );
}
