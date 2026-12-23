/** @module 책임: 판 위 한 줄의 자리와 높이, 화면 제목(읽기 도구용)을 정한다. 읽는 동안의 뼈대와 읽은 뒤의 줄이 같은 틀을 쓴다. */
import type { ReactNode } from 'react';

export function HomeHeaderRow({ children }: { readonly children?: ReactNode }) {
  return (
    <header className='flex h-12 shrink-0 items-start justify-between gap-3'>
      <h1 className='sr-only'>홈</h1>
      <div className='flex h-10 min-w-0 flex-1 items-center justify-between gap-3'>{children}</div>
    </header>
  );
}
