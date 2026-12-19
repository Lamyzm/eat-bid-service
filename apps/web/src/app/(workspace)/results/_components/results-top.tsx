/**
 * @module 책임: 결과 두 탭 판의 윗부분 — 답 상자와 조건 줄 — 을 한 자리에 묶는다. 보통 폭은 상자 아래 조건 줄이고(core9), 판이 줄기 둘
 * 이상으로 펼쳐지는 넓은 폭은 조건 줄을 상자 오른쪽에 세워 상자 안이 비지 않게 한다(`results-top.css`). 머리가 판 폭을 다 쓰는
 * 개표판(#1143)이면 넓은 폭에서도 아래에 둔다.
 */
import type { ReactNode } from 'react';

import './results-top.css';

export function ResultsTop({
  hero,
  conditions,
  stacked = false
}: {
  readonly hero: ReactNode;
  readonly conditions: ReactNode;
  /** 머리가 판 폭을 다 쓰는 그림이면 넓은 폭에서도 조건 줄을 아래에 둔다. 옆에 세우면 그림 축이 좁아진다. */
  readonly stacked?: boolean;
}) {
  return (
    <div className='results-top' data-stacked={stacked || undefined}>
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
