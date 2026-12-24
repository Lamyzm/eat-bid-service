/** @module 책임: 거름에 맞는 공고가 없을 때의 한 줄을 그린다. 마감 전인 공고가 아예 없는 것과 고른 조건 때문에 없는 것을 갈라 말한다. */
'use client';

import { customerStateCopy } from '@eatbid/state-words';

import { EmptyState } from '@/shared/ui/empty-state';

import { useNoticeFilter } from '../_hooks/use-notice-filter';

export function NoNotices() {
  const state = useNoticeFilter();
  const none = state.kind === 'ready' && state.value.open.total === 0;
  return (
    <EmptyState
      title={customerStateCopy(none ? 'block.empty.work' : 'block.empty.work-filtered').title}
    />
  );
}
