/** @module 책임: 거른 공고를 읽는 중·실패·없음·표 가운데 하나로 그리고 이어 읽는 단추를 붙인다. */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import type { Temporal } from '@eatbid/domain';

import { formatCount } from '@/shared/lib/number-format';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';
import { LoadingButton } from '@/shared/ui/loading-button';

import { RowsSkeleton } from '@/app/(admin)/admin/value-orders/_components/rows-skeleton';
import type { ValueOrderNoticesState } from '../hooks/use-value-order-notices';
import { NoticeTable } from './notice-table';
import { ReadingNote } from './table-note';
import { TablePanel } from './table-panel';

interface NoticeListProps {
  readonly state: ValueOrderNoticesState;
  readonly pickedBusinessId: string | null;
  readonly today: Temporal.PlainDate;
}

export function NoticeList({ state, pickedBusinessId, today }: NoticeListProps) {
  switch (state.kind) {
    case 'loading':
      return <RowsSkeleton rows={12} />;
    case 'failed':
      return <ReadFailure subject='공고' onRetry={state.retry} />;
    case 'forbidden':
      return <EmptyState title={customerStateCopy('block.forbidden').title} />;
    case 'notices':
      if (state.notices.length === 0) {
        return <EmptyState title='고른 조건에 맞는 공고가 없어요' />;
      }
      return (
        <div className='grid grid-cols-[minmax(0,1fr)] justify-items-center gap-3'>
          <TablePanel refreshing={state.refreshing}>
            <NoticeTable
              notices={state.notices}
              pickedBusinessId={pickedBusinessId}
              today={today}
            />
          </TablePanel>
          {state.more.failed ? (
            <p role='alert' className='text-label text-danger'>
              공고를 더 불러오지 못했어요
            </p>
          ) : null}
          {state.remaining === 0 ? null : (
            <LoadingButton
              variant='outline'
              size='sm'
              loading={state.more.pending}
              loadingLabel='불러오는 중…'
              onClick={state.more.run}
            >
              {formatCount(state.remaining)} 더 보기
            </LoadingButton>
          )}
          <ReadingNote tab='notice' />
        </div>
      );
  }
}
