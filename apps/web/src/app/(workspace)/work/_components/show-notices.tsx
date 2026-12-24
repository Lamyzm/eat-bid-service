/** @module 책임: 펼친 거름 칸에서 목록으로 돌아가는 단추(`공고 N건 보기`)와, 자료 판 바닥에 그 단추가 서는 줄을 그린다. 수는 지금 거름으로 거른 공고 수다. */
'use client';

import type { ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { useBoard } from '@/shared/ui/expand-board/expand-board';

import { useNoticeSummary } from '../_hooks/use-notice-summary';
import './show-notices.css';

export function ShowNotices() {
  const { close } = useBoard();
  const state = useNoticeSummary();
  return (
    <Button
      size='cta'
      data-slot='show-notices'
      className='h-11 text-control tabular-nums'
      aria-busy={state.kind === 'ready' && state.refreshing}
      onClick={close}
    >
      {state.kind === 'ready' ? `공고 ${formatCount(state.value.total)} 보기` : '공고 보기'}
    </Button>
  );
}

/** 자료 판(`TileSheet`)의 마지막 자식으로 둔다. 자료가 길어도 바닥에 남는다. */
export function SheetFoot({ children }: { readonly children?: ReactNode }) {
  return (
    <div data-slot='sheet-foot'>
      {children}
      <ShowNotices />
    </div>
  );
}
