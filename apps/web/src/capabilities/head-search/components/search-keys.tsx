/** @module 책임: PC 아래 판 맨 아래의 글쇠 안내 한 줄(↑↓ 고르기·Enter 열기·Esc 닫기·Ctrl K)을 그린다. */
import { Kbd as BaseKbd } from '@/shared/ui/kbd';

/** 시안의 글쇠 조각(흰 바탕·얇은 테두리·작은 반경)이다. 공유 부품은 그대로 두고 이 판 안에서만 덮어쓴다. */
function Kbd({ children }: { readonly children: React.ReactNode }) {
  return (
    <BaseKbd className='h-4.5 rounded-badge border border-line bg-panel px-1 text-table font-semibold text-ink-3'>
      {children}
    </BaseKbd>
  );
}

export function SearchKeys() {
  return (
    <div
      aria-hidden
      className='flex items-center gap-3.5 border-t border-line px-4 py-2.5 text-table text-ink-3'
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
        <Kbd>K</Kbd>를 누르면 어디서든 찾을 수 있어요
      </span>
    </div>
  );
}
