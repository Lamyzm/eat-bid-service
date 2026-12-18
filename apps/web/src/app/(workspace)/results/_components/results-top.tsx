/**
 * @module 책임: 결과 두 탭 판의 윗부분 — 답 상자와 조건 줄 — 을 한 자리에 묶는다. 보통 폭은 상자 아래 조건 줄이고(core9), 판이 줄기 둘
 * 이상으로 펼쳐지는 넓은 폭은 조건 줄을 상자 오른쪽에 세워 상자 안이 비지 않게 한다(`results-top.css`).
 */
import type { ReactNode } from 'react';

import './results-top.css';

export function ResultsTop({
  hero,
  conditions
}: {
  readonly hero: ReactNode;
  readonly conditions: ReactNode;
}) {
  return (
    <div className='results-top'>
      <div className='results-top-in'>
        {hero}
        <div
          data-slot='results-conditions'
          className='flex flex-wrap items-center gap-x-4 gap-y-2 px-2 pt-3 pb-1 max-sm:px-1'
        >
          {conditions}
        </div>
      </div>
    </div>
  );
}
