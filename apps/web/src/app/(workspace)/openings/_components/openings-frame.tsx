/** @module 책임: 전국 개찰 화면의 세 자리 — 제목 줄, 회색 그림 자리, 고른 공고의 정보 줄 — 를 놓는다. 읽는 동안과 실패, 다 읽은 뒤가 같은 자리를 쓴다. */
import type { ReactNode, Ref } from 'react';

import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import '@/shared/ui/expand-board/expand-board.css';

import './openings-frame.css';

export function OpeningsFrame({
  heading,
  children
}: {
  readonly heading: ReactNode;
  /** `DayStage`와 정보 줄이다. */
  readonly children: ReactNode;
}) {
  return (
    <BoardScreen header={heading}>
      <h2 className='sr-only'>하루 개찰 결과</h2>
      {children}
    </BoardScreen>
  );
}

export function DayStage({
  ref,
  pane,
  busy = false,
  children
}: {
  readonly ref?: Ref<HTMLElement>;
  readonly pane: 'picture' | 'table';
  /** 새 날이나 새 결과를 받는 중이다. */
  readonly busy?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <section
      ref={ref}
      aria-label='하루 개찰'
      aria-busy={busy}
      data-slot='day-stage'
      data-pane={pane}
      data-tile-tone='grey'
    >
      {children}
    </section>
  );
}
