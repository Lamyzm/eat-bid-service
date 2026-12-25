/** @module 책임: 펼친 놓쳤지만 칸 — 왼쪽 1년의 숫자와 달마다 막대와 값 방식 표, 오른쪽 그 공고들 — 를 잇는다. 왼쪽은 홈이 이미 센 숫자라 펼치는 순간 서고, 표의 방식 셋과 오른쪽만 새로 읽는다. */
'use client';

import Link from 'next/link';

import { buildResultsRoute } from '@/routing/results';
import { formatCount } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Icons } from '@/shared/ui/icons';
import { Skeleton } from '@/shared/ui/skeleton';

import { Refreshing } from '@/app/(workspace)/home/_components/refreshing';
import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { useMissedAuctions, type MissedAuctions } from '../hooks/use-missed-auctions';
import { methodRows } from '../utils/present-methods';
import { WOULD_WIN_TITLE, type ReplayWins } from '../utils/present-missed';
import { AuctionsSheet } from './auctions-sheet';
import { MethodTable } from './method-table';
import { MissedTotal } from './missed-total';
import { PairBars } from './pair-bars';

export default function MissedFull({
  wins,
  winsRefreshing
}: {
  readonly wins: ReplayWins;
  /** 홈의 숫자가 아직 앞 사업장의 것이다. */
  readonly winsRefreshing: boolean;
}) {
  const listed = useMissedAuctions();
  const refreshing = listed.kind === 'ready' && listed.refreshing;
  return (
    <TileFull>
      {/* 홈의 숫자와 방식 숫자가 한 표에 서므로 둘 다 새 사업장의 것이 될 때까지 함께 흐리다. */}
      <Refreshing active={winsRefreshing || refreshing}>
        <TileSide>
          <MissedTotal figures={wins.figures} />
          <PairBars wins={wins} />
          <MethodTable
            rows={methodRows(wins.figures, listed.kind === 'ready' ? listed.value.methods : null)}
            reading={listed.kind === 'pending'}
          />
          <Basis compared={wins.figures.compared} />
        </TileSide>
      </Refreshing>
      <Refreshing active={refreshing}>
        <MissedSheet listed={listed} />
      </Refreshing>
    </TileFull>
  );
}

function MissedSheet({ listed }: { readonly listed: ReadState<MissedAuctions> }) {
  switch (listed.kind) {
    case 'pending':
      return (
        <TileSheet title={<Skeleton className='h-7 w-40' />}>
          <Skeleton className='h-80 w-full' />
        </TileSheet>
      );
    case 'failed':
      return (
        <TileSheet title={WOULD_WIN_TITLE}>
          <ReadFailure subject='공고' onRetry={listed.retry} />
        </TileSheet>
      );
    case 'ready':
      return <AuctionsSheet listed={listed.value} />;
  }
}

/** 어디서 셌는지와, 방식마다의 성적까지 볼 결과의 `eatbid 값이었다면 낙찰` 칸을 고른 사업장 그대로 펼쳐 여는 단추다. */
function Basis({ compared }: { readonly compared: number }) {
  const { picked } = usePickedBusinesses();
  return (
    <div
      data-slot='missed-basis'
      className='flex shrink-0 items-center justify-between gap-3 text-table sm:text-label'
    >
      <p className='text-tile-sub tabular-nums'>
        최근 1년, <span className='whitespace-nowrap'>내가 넣은 공고</span>{' '}
        <span className='whitespace-nowrap'>{formatCount(compared)} 기준</span>
      </p>
      <Link
        href={buildResultsRoute({ businessIds: picked, open: 'model' })}
        className={cn(
          buttonVariants({ size: 'sm' }),
          'gap-0.5 bg-tile-ink pr-3 text-control text-tile-ground hover:bg-tile-ink/90 focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tile-ink focus-visible:outline-solid'
        )}
      >
        <span className='sr-only'>결과 화면에서 </span>자세히 보기
        <Icons.chevronRight aria-hidden />
      </Link>
    </div>
  );
}
