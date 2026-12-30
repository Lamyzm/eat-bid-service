/**
 * @module 책임: 펼친 놓쳤지만 칸 — 왼쪽 1년의 숫자와 달마다 막대와 값 방식 표, 오른쪽 그 공고들 — 를 잇는다. 달을 고르면 막대를 뺀 모두와 `자세히 보기`가 그달을
 * 따른다. 왼쪽은 홈이 이미 센 숫자라 펼치는 순간 서고, 표의 방식 셋과 오른쪽만 새로 읽는다.
 */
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
import { monthNumber } from '@/app/(workspace)/home/_utils/kst-text';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import {
  useMethodComparison,
  useMissedAuctions,
  type MissedAuctions
} from '../hooks/use-missed-auctions';
import { usePickedMonth } from '../hooks/use-picked-month';
import { comparisonIn, methodRows } from '../utils/present-methods';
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
  const { picked, pickMonth } = usePickedMonth(wins.months);
  const month = picked?.month ?? null;
  const figures = picked?.figures ?? wins.figures;
  const comparison = useMethodComparison();
  const listed = useMissedAuctions(month);
  const methods = comparison.kind === 'ready' ? comparison.value : null;
  return (
    <TileFull>
      {/* 홈의 숫자와 방식 숫자가 한 표에 서므로 둘 다 새 사업장의 것이 될 때까지 함께 흐리다. */}
      <Refreshing active={winsRefreshing || (comparison.kind === 'ready' && comparison.refreshing)}>
        <TileSide>
          <MissedTotal figures={figures} widest={wins.figures} />
          <PairBars wins={wins} picked={month} onPick={pickMonth} />
          {comparison.kind === 'failed' && listed.kind !== 'failed' ? (
            <div data-slot='missed-methods'>
              <ReadFailure subject='값 방식' onRetry={comparison.retry} />
            </div>
          ) : (
            <MethodTable
              rows={methodRows(
                figures,
                methods === null || month === null ? methods : comparisonIn(methods, month)
              )}
              reading={comparison.kind === 'pending'}
            />
          )}
          <Basis compared={figures.compared} month={month} />
        </TileSide>
      </Refreshing>
      <Refreshing active={listed.kind === 'ready' && listed.refreshing}>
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

/** 어디서 셌는지와, 결과의 `eatbid 값이었다면 낙찰` 칸을 고른 사업장과 달 그대로 펼쳐 여는 단추다. */
function Basis({ compared, month }: { readonly compared: number; readonly month: string | null }) {
  const { picked } = usePickedBusinesses();
  return (
    <div
      data-slot='missed-basis'
      className='flex shrink-0 items-center justify-between gap-3 text-table sm:text-label'
    >
      <p className='text-tile-sub tabular-nums'>
        {month === null ? '최근 1년' : `${monthNumber(month)}월`},{' '}
        <span className='whitespace-nowrap'>내가 넣은 공고</span>{' '}
        <span className='whitespace-nowrap'>{formatCount(compared)} 기준</span>
      </p>
      <Link
        href={buildResultsRoute({ businessIds: picked, month, open: 'model' })}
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
