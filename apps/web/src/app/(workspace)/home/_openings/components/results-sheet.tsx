/** @module 책임: 오늘 나온 결과의 자료 판 — 마지막 수집, 휴대폰의 지역 고르기, 새 결과가 맨 위에 붙는 목록 — 를 그린다. */
'use client';

import Link from 'next/link';

import type { RecentResultsRead } from '@/api/intake';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';
import { Icons } from '@/shared/ui/icons';

import { CollectedLine } from '@/app/(workspace)/home/_components/collected-line';
import { FeedRowsSkeleton } from '@/app/(workspace)/home/_components/feed-row';
import { FeedList } from '@/app/(workspace)/home/_components/feed-list';
import { SidoSelect } from '@/app/(workspace)/home/_components/sido-select';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { useRecentResults } from '../hooks/use-recent-results';
import type { SidoCount } from '../utils/present-openings';
import { resultKey, resultsTitle, type ResultWire } from '../utils/present-results';
import { ResultRow } from './result-row';

const renderResult = (result: ResultWire) => <ResultRow result={result} />;

export function ResultsSheet({
  sidos,
  picked,
  onPick
}: {
  readonly sidos: readonly SidoCount[];
  readonly picked: SidoCount | null;
  readonly onPick: (sido: string | null) => void;
}) {
  const state = useRecentResults(picked?.id ?? null);
  return (
    <TileSheet
      title={resultsTitle(state.kind === 'ready' ? state.value : null, sidos)}
      description={
        <>
          <CollectedLine lane='results' />
          <div className='mt-2 flex items-center justify-between gap-3'>
            <SidoSelect
              className='lg:hidden'
              options={sidos}
              value={picked?.id ?? null}
              onChange={onPick}
            />
            <Link
              href='/results/others'
              className='ml-auto inline-flex items-center gap-0.5 rounded-focus font-semibold text-ink-2 underline-offset-4 hover:underline lg:ml-0'
            >
              지난 30일 낙찰
              <Icons.chevronRight aria-hidden className='size-4 text-ink-3' />
            </Link>
          </div>
        </>
      }
    >
      <ResultList state={state} />
    </TileSheet>
  );
}

function ResultList({ state }: { readonly state: ReadState<RecentResultsRead> }) {
  switch (state.kind) {
    case 'pending':
      return <FeedRowsSkeleton />;
    case 'failed':
      return <ReadFailure subject='오늘 나온 결과' onRetry={state.retry} />;
    case 'ready':
      return (
        <FeedList
          lane='results'
          label='오늘 나온 결과'
          scope={state.value.asked.sido ?? '전국'}
          rows={state.value.recent.rows}
          asOf={state.value.meta.asOf}
          total={state.value.recent.total}
          refreshing={state.refreshing}
          rowKey={resultKey}
          renderRow={renderResult}
          empty='오늘 나온 결과가 아직 없어요'
        />
      );
  }
}
