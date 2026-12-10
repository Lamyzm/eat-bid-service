/**
 * @module 책임: 수집 모드 상세 화면을 조립한다 — 보드로 돌아가는 길, 머리(모드 이름·관측 시각), 지금 상태와 기준, 회차 이력을 놓고 주기에 맞춰
 * 다시 읽는다(#576). 위반은 모드에 붙지 않아 보드의 원장 목록에만 있다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import type { CollectionSourceRead } from '@/api/operator';
import { formatCount } from '@/shared/lib/number-format';
import { EmptyState } from '@/shared/ui/empty-state';
import { Icons } from '@/shared/ui/icons';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

import { StaleNotice } from '@/app/(admin)/admin/collection/_components/stale-notice';
import { clockText, momentText } from '@/app/(admin)/admin/collection/_utils/present-collection';
import { useCollectionSource } from '../hooks/use-collection-source';
import { SourceFacts } from './source-facts';
import { TickTable } from './tick-table';

const TITLE_ID = 'collection-source-title';

function BackToBoard() {
  return (
    <Link
      href='/admin/collection'
      aria-label='수집 보드'
      className='pressable grid size-10 place-items-center rounded-control text-ink-3 hover:bg-press focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'
    >
      <Icons.chevronLeft aria-hidden className='size-5' />
    </Link>
  );
}

export function SourceScreen({
  collectionSourceId,
  initial
}: {
  readonly collectionSourceId: string;
  readonly initial: CollectionSourceRead;
}) {
  const state = useCollectionSource(collectionSourceId, initial);
  if (state.kind === 'not-found') notFound();
  if (state.kind === 'forbidden') {
    return (
      <PageFrame
        width='wide'
        labelledBy={TITLE_ID}
        slot='admin-collection-source'
        className='gap-4 pt-5'
      >
        <PageHeader id={TITLE_ID} title='수집' />
        <EmptyState title={customerStateCopy('block.forbidden').title} />
      </PageFrame>
    );
  }

  const { summary, ticks, observedAt } = state.response;
  const earliest = ticks.at(-1);
  return (
    <PageFrame
      width='wide'
      labelledBy={TITLE_ID}
      slot='admin-collection-source'
      className='gap-5 pt-5'
    >
      <div className='flex items-center gap-2'>
        <BackToBoard />
        <div className='min-w-0 flex-1'>
          <PageHeader
            id={TITLE_ID}
            title={summary.mode}
            aside={
              <span className='text-label text-ink-3 tabular-nums'>
                {clockText(observedAt)} 기준
              </span>
            }
          />
        </div>
      </div>
      {state.stale ? <StaleNotice retry={state.retry} observedAt={observedAt} /> : null}
      <SourceFacts summary={summary} ticks={ticks} observedAt={observedAt} />
      <section aria-labelledby='collection-ticks-title' className='grid min-w-0 gap-3'>
        <div className='flex items-baseline justify-between gap-3'>
          <h2 id='collection-ticks-title' className='text-body font-bold text-ink-1'>
            실행 이력
          </h2>
          <p className='text-label text-ink-3 tabular-nums'>
            {earliest === undefined
              ? formatCount(0, '개')
              : `${formatCount(ticks.length, '개')} · ${momentText(earliest.startedAt)}부터`}
          </p>
        </div>
        {ticks.length === 0 ? (
          <EmptyState title='최근 실행이 없어요' />
        ) : (
          <div className='min-w-0 rounded-panel border border-line bg-panel'>
            <TickTable ticks={ticks} observedAt={observedAt} />
          </div>
        )}
      </section>
    </PageFrame>
  );
}
