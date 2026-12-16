/** @module 책임: PC 아래 판 맨 아래의 글쇠 안내 한 줄(↑↓ 고르기·Enter 열기·Esc 닫기·Ctrl K)을 그린다. */
import { Kbd } from '@/shared/ui/kbd';

export function SearchKeys() {
  return (
    <div
      aria-hidden
      className='flex items-center gap-3.5 border-t border-line px-4 py-2.5 text-label text-ink-3'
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
        어느 화면에서나
        <Kbd>Ctrl</Kbd>
        <Kbd>K</Kbd>
      </span>
    </div>
  );
}
