/**
 * @module 책임: 업체 찾기의 판 하나(제목·찾기 칸 자리와 그 아래 내용 자리)를 그린다. 화면과 불러오는 동안의 뼈대가 같은 판을 써 칸이 같은
 * 자리에 선다(시안 core9 firm-search: 판 하나).
 */
import type { ReactNode } from 'react';

import { FirmsTitle } from './firms-frame';

export function SearchBoard({
  form,
  children
}: {
  /** 찾기 칸이다. 뼈대는 같은 높이의 자리만 둔다. */
  readonly form: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-labelledby='firms-title'
      data-slot='firm-search-board'
      className='grid min-w-0 grid-cols-1 content-start gap-4 rounded-panel bg-panel px-panel pt-4 pb-5 shadow-panel'
    >
      <div className='grid gap-3'>
        <FirmsTitle>업체 찾기</FirmsTitle>
        {form}
      </div>
      {children}
    </section>
  );
}
