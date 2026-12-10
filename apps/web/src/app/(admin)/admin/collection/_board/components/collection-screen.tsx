/**
 * @module 책임: 수집 관제 보드 화면을 조립한다 — 머리(관측 시각), 요약 띠, 모드 표, 열린 위반 목록을 한 화면에 놓고 주기에 맞춰 다시 읽는다(#576).
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';

import type { CollectionBoardRead } from '@/api/operator';
import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { EmptyState } from '@/shared/ui/empty-state';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

import { StaleNotice } from '@/app/(admin)/admin/collection/_components/stale-notice';
import { clockText } from '@/app/(admin)/admin/collection/_utils/present-collection';
import { useCollectionBoard } from '../hooks/use-collection-board';
import { SourceBoard } from './source-board';
import { SummaryBand } from './summary-band';
import { ViolationList } from './violation-list';

const TITLE_ID = 'collection-title';

function Section({
  id,
  title,
  aside,
  children
}: {
  readonly id: string;
  readonly title: string;
  readonly aside?: React.ReactNode;
  readonly children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className='grid min-w-0 gap-3'>
      <div className='flex items-baseline justify-between gap-3'>
        <h2 id={id} className='text-body font-bold text-ink-1'>
          {title}
        </h2>
        {aside === undefined ? null : <p className='text-label text-ink-3 tabular-nums'>{aside}</p>}
      </div>
      {children}
    </section>
  );
}

export function CollectionScreen({ initial }: { readonly initial: CollectionBoardRead }) {
  const state = useCollectionBoard(initial);

  if (state.kind === 'forbidden') {
    return (
      <PageFrame width='wide' labelledBy={TITLE_ID} slot='admin-collection' className='gap-4 pt-5'>
        <PageHeader id={TITLE_ID} title='수집' />
        <EmptyState title={customerStateCopy('block.forbidden').title} />
      </PageFrame>
    );
  }

  const board = state.response;
  const truncated = board.openViolationTotal > board.openViolations.length;
  return (
    <PageFrame width='wide' labelledBy={TITLE_ID} slot='admin-collection' className='gap-5 pt-5'>
      <PageHeader
        id={TITLE_ID}
        title='수집'
        aside={
          <span className='text-label text-ink-3 tabular-nums'>
            {clockText(board.observedAt)} 기준
          </span>
        }
      />
      {state.stale ? <StaleNotice retry={state.retry} observedAt={board.observedAt} /> : null}
      <SummaryBand board={board} />
      <Section
        id='collection-sources-title'
        title='모드'
        aside={formatCount(board.sources.length, '개')}
      >
        {board.sources.length === 0 ? (
          <EmptyState title='등록된 수집 모드가 없어요' />
        ) : (
          <div className='min-w-0 rounded-panel border border-line bg-panel'>
            <SourceBoard sources={board.sources} observedAt={board.observedAt} />
          </div>
        )}
      </Section>
      <Section
        id='collection-violations-title'
        title='열린 경보'
        aside={
          truncated
            ? `${groupDigits(board.openViolationTotal)}건 중 ${groupDigits(board.openViolations.length)}건`
            : board.lastEvaluationAt === null
              ? undefined
              : `마지막 감시 ${clockText(board.lastEvaluationAt)}`
        }
      >
        <div
          className={
            board.openViolations.length === 0
              ? undefined
              : 'min-w-0 rounded-panel border border-line bg-panel'
          }
        >
          <ViolationList
            violations={board.openViolations}
            observedAt={board.observedAt}
            lastEvaluationAt={board.lastEvaluationAt}
          />
        </div>
      </Section>
    </PageFrame>
  );
}
