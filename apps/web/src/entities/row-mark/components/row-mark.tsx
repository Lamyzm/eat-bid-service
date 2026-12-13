/**
 * @module 책임: 줄 앞 모양 일곱(16px·선 1.5)을 SVG로 그리고 상태 이름을 숨은 낱말로 붙인다. 어느 상태가 어느 모양인지는 `present-row-mark`가 정한다.
 */
import type { ReactNode } from 'react';

import { presentRowMark, type RowMarkKind, type RowMarkShape } from '../utils/present-row-mark';

export type { RowMarkKind } from '../utils/present-row-mark';

// 모양 path는 부품판 `kit/final/final.js`의 `KIT.GL` 그대로다(2026-12-14). 색은 뜻 하나씩이다 — 진행은 `ink-2`, 기다림·답 없음은 `ink-3`,
// 낙찰은 `ink-1` 채움, 하한미달만 빨강 표시색. 파랑은 eatbid 값과 누르는 것의 색이라 줄 앞 모양에 쓰지 않는다.
const RING = { cx: 8, cy: 8, r: 6.25, fill: 'none', strokeWidth: 1.5 } as const;
const LINE = {
  fill: 'none',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round'
} as const;

const SHAPES: Readonly<Record<RowMarkShape, ReactNode>> = {
  ready: (
    <g className='stroke-ink-2'>
      <circle {...RING} />
      <circle cx={8} cy={8} r={2} stroke='none' className='fill-ink-2' />
    </g>
  ),
  // 들어감은 오른쪽 화살촉이다 — 체크는 낙찰 하나에만 둔다.
  entered: (
    <g className='stroke-ink-2'>
      <circle {...RING} />
      <path d='M6.8 5.2 9.6 8l-2.8 2.8' {...LINE} />
    </g>
  ),
  pending: (
    <g className='stroke-ink-3'>
      <circle {...RING} strokeDasharray='2.6 2.3' />
    </g>
  ),
  none: (
    <g className='stroke-ink-3'>
      <circle {...RING} />
      <path d='M5.5 8h5' {...LINE} />
    </g>
  ),
  win: (
    <g>
      <circle cx={8} cy={8} r={7} className='fill-ink-1' />
      <path d='M5 8.2 7 10.2 11 6' {...LINE} strokeWidth={1.6} className='stroke-panel' />
    </g>
  ),
  above: <path d='M8 2.2 13.8 12.6H2.2Z' {...LINE} className='stroke-ink-2' />,
  under: (
    <g>
      <path d='M8 13.8 2.2 3.4h11.6Z' className='fill-danger-mark' />
      <path d='M5.6 6.4h4.8' {...LINE} className='stroke-panel' />
    </g>
  )
};

export function RowMark({ kind }: { readonly kind: RowMarkKind }) {
  const { shape, label } = presentRowMark(kind);
  return (
    <span data-slot='row-mark' data-shape={shape} className='inline-flex shrink-0 align-[-3px]'>
      <svg viewBox='0 0 16 16' width={16} height={16} aria-hidden='true' className='size-4'>
        {SHAPES[shape]}
      </svg>
      <span className='sr-only'>{label} </span>
    </span>
  );
}
