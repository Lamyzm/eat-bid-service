/** @module 책임: 전화할 곳 화면에서 목록을 읽는 동안·볼 수 없음·읽지 못함·읽음 가운데 하나를 고른다(#1689). */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import type { ReactNode } from 'react';

import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';

import { useCallList } from '../_call-list/hooks/use-call-list';
import { CallBoard } from './call-board';
import { CallListScreenSkeleton } from './call-list-skeleton';
import { FirmsFrame } from './firms-frame';

const TITLE_ID = 'call-list-title';

export function CallListScreen() {
  const state = useCallList();
  switch (state.kind) {
    case 'reading':
      return <CallListScreenSkeleton />;
    case 'forbidden':
      return (
        <Notice>
          <EmptyState title={customerStateCopy('block.forbidden').title} />
        </Notice>
      );
    case 'failed':
      return (
        <Notice>
          <ReadFailure subject='전화할 곳' onRetry={state.retry} retrying={state.retrying} />
        </Notice>
      );
    case 'ready':
      return (
        <CallBoard
          titleId={TITLE_ID}
          response={state.response}
          behind={state.behind}
          readAt={state.readAt}
        />
      );
  }
}

/** 목록을 보일 수 없을 때도 제목과 탭은 남는다. */
function Notice({ children }: { readonly children: ReactNode }) {
  return <FirmsFrame titleId={TITLE_ID}>{children}</FirmsFrame>;
}
