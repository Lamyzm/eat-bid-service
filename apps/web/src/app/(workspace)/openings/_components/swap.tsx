/** @module 책임: 같은 자리에서 하루 화면의 줄과 다시 보기의 줄을 바꿔 보인다. 자리의 크기는 하루 화면의 줄이 정하므로 바뀌어도 아래가 밀리지 않는다. */
import type { ReactNode } from 'react';

import './swap.css';

export function Swap({
  replaying,
  replay,
  children
}: {
  readonly replaying: boolean;
  readonly replay: ReactNode;
  /** 하루 화면의 줄이다. */
  readonly children: ReactNode;
}) {
  return (
    <div className='relative shrink-0'>
      <div data-slot='swap-side' inert={replaying}>
        {children}
      </div>
      {/* 다시 보기가 서지 못하는 좁은 창에는 이 줄도 없다. */}
      <div data-slot='swap-side' inert={!replaying} className='absolute inset-0 max-lg:hidden'>
        {replay}
      </div>
    </div>
  );
}
