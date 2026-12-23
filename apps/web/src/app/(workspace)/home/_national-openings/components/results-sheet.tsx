/** @module 책임: 오늘 나온 결과의 자료 판 — 개찰·결과 수와 마지막 수집 한 줄, 휴대폰의 지역 고르기, 새 결과가 맨 위에 붙는 목록 — 를 그린다. */
'use client';

import type { RecentResultsRead } from '@/api/intake';
import { formatCount } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';
import { FlowText } from '@/shared/ui/flow-number';

import { CollectedAt } from '@/app/(workspace)/home/_components/collected-line';
import { FeedRowsSkeleton } from '@/app/(workspace)/home/_components/feed-row';
import { FeedList } from '@/app/(workspace)/home/_components/feed-list';
import { SheetLink } from '@/app/(workspace)/home/_components/sheet-link';
import { SidoSelect } from '@/app/(workspace)/home/_components/sido-select';
import { kstDayOf } from '@/app/(workspace)/home/_utils/national-days';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { useRecentResults } from '../hooks/use-recent-results';
import type { OpeningDay, SidoCount } from '../utils/present-openings';
import { openedCount, resultKey, resultsTitle } from '../utils/present-results';
import { ResultRow } from './result-row';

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
  // 제목과 수는 지금 보이는 줄이 걸린 지역을 말한다. 지역을 바꾸는 동안에는 앞 지역이고, 보이는 줄이 없으면 고른 지역이다.
  const sido = read === null ? (picked?.id ?? null) : read.asked.sido;
  return (
    <TileSheet
      title={resultsTitle(sido, openingDay.sidos)}
      description={
        <>
          <p className='flex flex-wrap items-baseline gap-x-3.5'>
            <HeadCount label='개찰' count={openedCount(sido, openingDay)} />
            <HeadCount label='결과' count={read?.recent.total ?? null} />
            <CollectedAt lane='results' />
          </p>
          <SidoSelect
            className='mt-2 lg:hidden'
            options={openingDay.sidos}
            value={picked}
            onChange={(next) => onPick(next?.id ?? null)}
          />
        </>
      }
    >
      <ResultList state={state} />
    </TileSheet>
  );
}

/** 이름과 굵은 수 한 쌍이다. 아직 못 읽은 수는 `–`다. */
function HeadCount({ label, count }: { readonly label: string; readonly count: number | null }) {
  return (
    <span>
      {label}{' '}
      <b className='text-heading text-ink-1 tabular-nums'>
        {count === null ? '–' : <FlowText>{formatCount(count)}</FlowText>}
      </b>
    </span>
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
        <>
          <FeedList
            lane='results'
            label='오늘 나온 결과'
            scope={state.value.asked.sido ?? '전국'}
            rows={state.value.recent.rows}
            asOf={state.value.meta.asOf}
            total={state.value.recent.total}
            refreshing={state.refreshing}
            rowKey={resultKey}
            renderRow={(result) => (
              <ResultRow result={result} today={kstDayOf(state.value.meta.asOf)} />
            )}
            empty='오늘 나온 결과가 아직 없어요'
          />
          {/* 오늘 결과를 다 본 자리에서 지난 결과로 잇는다. */}
          <p className='flex justify-center pt-4 pb-2 text-label'>
            <SheetLink href='/results/others'>내 지역 최근 30일 낙찰</SheetLink>
          </p>
        </>
      );
  }
}
