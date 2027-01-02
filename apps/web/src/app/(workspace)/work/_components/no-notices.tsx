/** @module 책임: 거름에 맞는 공고가 없을 때의 한 줄을 그린다. 마감 전인 공고가 아예 없는 것과 고른 조건 때문에 없는 것을 구분하고, 지역과 품목만 걸었으면 그 이름을 부른다. */
'use client';

import { customerStateCopy } from '@eatbid/state-words';

import { EmptyState } from '@/shared/ui/empty-state';

import { useNoticeFilter } from '../_hooks/use-notice-filter';
import { scopeName } from '../_utils/condition-words';

export function NoNotices() {
  const state = useNoticeFilter();
  if (state.kind === 'ready' && state.value.open.total === 0)
    return <EmptyState title={customerStateCopy('block.empty.work').title} />;
  const scope = state.kind === 'ready' ? scopeName(state.value) : null;
  return (
    <EmptyState
      title={customerStateCopy('block.empty.work-filtered', scope === null ? {} : { scope }).title}
    />
  );
}
