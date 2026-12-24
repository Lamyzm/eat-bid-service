/** @module 책임: 펼친 판 안의 자료 한 덩이를 읽기 상태(받는 중·받음·실패)로 갈라 그린다. */
import type { ReactNode } from 'react';

import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';

import type { ReadState } from '../_utils/read-state';
import { Refreshing } from './refreshing';

const ROWS = [0, 1, 2, 3, 4, 5, 6, 7];

export function ReadSheet<Value>({
  state,
  subject,
  children
}: {
  readonly state: ReadState<Value>;
  /** 실패했을 때 `{무엇}을 불러오지 못했어요`의 무엇이다. */
  readonly subject: string;
  readonly children: (value: Value) => ReactNode;
}) {
  switch (state.kind) {
    case 'pending':
      return ROWS.map((row) => <Skeleton key={row} className='mb-2 h-10 w-full' />);
    case 'failed':
      return (
        <div className='p-3'>
          <ReadFailure subject={subject} onRetry={state.retry} />
        </div>
      );
    case 'ready':
      return <Refreshing active={state.refreshing}>{children(state.value)}</Refreshing>;
  }
}

export function EmptyNote({ children }: { readonly children: ReactNode }) {
  return <p className='px-3 py-10 text-center text-label text-ink-3'>{children}</p>;
}
