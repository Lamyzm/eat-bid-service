/** @module 책임: A4 종이 한 쪽과, 넓은 화면에서 두 쪽을 나란히 놓는 자리를 그린다. 크기와 인쇄 배치는 `paper.css`가 소유한다(#1693). */
import type { ReactNode } from 'react';

import './paper.css';

export function Papers({ children }: { readonly children: ReactNode }) {
  return (
    <div data-slot='call-script-papers'>
      <div>{children}</div>
    </div>
  );
}

export function Paper({ children }: { readonly children: ReactNode }) {
  return (
    <article data-slot='call-script-paper' className='bg-panel shadow-panel'>
      {children}
    </article>
  );
}
