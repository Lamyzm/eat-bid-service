/** @module 책임: 오늘 나온 결과의 자료 판 — 오늘 개찰 수와 나온 결과 수, 마지막 수집, 휴대폰의 지역 고르기, 새 결과가 맨 위에 붙는 목록 — 를 그린다. */
'use client';

import type { RecentResultsRead } from '@/api/intake';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';

import { CollectedLine } from '@/app/(workspace)/home/_components/collected-line';
import { FeedRowsSkeleton } from '@/app/(workspace)/home/_components/feed-row';
import { FeedList } from '@/app/(workspace)/home/_components/feed-list';
import { SheetLink } from '@/app/(workspace)/home/_components/sheet-link';
import { SidoSelect } from '@/app/(workspace)/home/_components/sido-select';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { useRecentResults } from '../hooks/use-recent-results';
import type { OpeningDay, SidoCount } from '../utils/present-openings';
import { countsSentence, resultKey, resultsTitle, type ResultWire } from '../utils/present-results';
import { ResultRow } from './result-row';

const renderResult = (result: ResultWire) => <ResultRow result={result} />;

export function ResultsSheet({
  openingDay,
  picked,
  onPick
}: {
  readonly openingDay: OpeningDay;
  readonly picked: SidoCount | null;
  readonly onPick: (sido: string | null) => void;
}) {
  const state = useRecentResults(picked?.id ?? null);
  const read = state.kind === 'ready' ? state.value : null;
  return (
    <TileSheet
      title={resultsTitle(read, openingDay.sidos)}
      description={
        <>
          <p className='text-ink-2 tabular-nums'>{countsSentence(read, openingDay)}</p>
          <div className='flex flex-wrap items-center gap-x-4'>
            <CollectedLine lane='results' brief />
            <SheetLink href='/results/others'>내 지역 최근 30일 낙찰</SheetLink>
          </div>
          <SidoSelect
            className='mt-2 lg:hidden'
            options={openingDay.sidos}
            value={picked?.id ?? null}
            onChange={onPick}
          />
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
