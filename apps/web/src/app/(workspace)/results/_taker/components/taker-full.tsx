/** @module 책임: 펼친 `가장 많이 낙찰받은 업체` 칸 — 왼쪽 순위, 오른쪽 고른 업체가 낙찰한 내 공고 — 을 잇는다. 처음에는 접은 칸에서 누른 업체나
 * 1위를 고른다. */
'use client';

import type { MyWinnerRankingV1Response } from '@eatbid/contracts/api/v1/me';
import Link from 'next/link';
import { useState } from 'react';

import { buildFirmRoute } from '@/routing/firm';
import { formatCount } from '@/shared/lib/number-format';
import { buttonVariants } from '@/shared/ui/button';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { useRevealPick } from '@/shared/ui/expand-board/use-reveal-pick';
import { Icons } from '@/shared/ui/icons';
import { Skeleton } from '@/shared/ui/skeleton';

import { EmptyNote, ReadSheet } from '@/app/(workspace)/results/_components/read-sheet';
import { Refreshing } from '@/app/(workspace)/results/_components/refreshing';
import { useBoardBusinesses } from '@/app/(workspace)/results/_hooks/use-board-businesses';
import { useBoardScope } from '@/app/(workspace)/results/_hooks/use-board-scope';
import { useWinners } from '../hooks/use-winners';
import { fullRanks, type FullRank } from '../utils/present-full-ranking';
import { medianText } from '../utils/median-text';
import { RankList } from './rank-list';
import { WinnerTable } from './winner-table';

export default function TakerFull({
  ranking,
  firstPick
}: {
  /** 새 기간의 순위를 받는 동안 null이다. */
  readonly ranking: MyWinnerRankingV1Response | null;
  /** 접은 칸에서 눌러 온 업체다. */
  readonly firstPick: string | null;
}) {
  const { businesses } = useBoardBusinesses();
  const [chosen, setChosen] = useState(firstPick);
  const reveal = useRevealPick(firstPick !== null);
  if (ranking === null) return <TakerWait />;
  const rows = fullRanks(ranking, businesses);
  // 기간을 바꿔 고른 업체가 순위에서 빠지면 다시 1위다.
  const picked = rows.find(({ supplierPartyId }) => supplierPartyId === chosen) ?? rows[0];
  return (
    <TileFull>
      <TileSide
        description={`넣은 공고 ${formatCount(ranking.entered)}에서 ${formatCount(ranking.winnerCount, '곳')}이 낙찰받았어요`}
      >
        <RankList
          rows={rows}
          pickedId={picked?.supplierPartyId ?? null}
          listRef={reveal}
          onPick={setChosen}
        />
      </TileSide>
      {picked === undefined ? null : <WinnerSheet picked={picked} />}
    </TileFull>
  );
}

/** 받는 동안에도 `업체 보기` 단추의 높이를 지켜 아래 표가 밀리지 않는다. */
const SHEET_TITLE = 'flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1';
const WAIT_ROWS = [0, 1, 2, 3, 4, 5, 6, 7];

/** 새 기간의 순위를 받는 동안 같은 자리에 선다. */
function TakerWait() {
  return (
    <TileFull>
      <TileSide description={<Skeleton className='h-lh w-3/5 bg-tile-line' />}>
        <div className='grid min-h-0 flex-1 auto-rows-min gap-1.25 overflow-hidden py-1'>
          {WAIT_ROWS.map((row) => (
            <Skeleton key={row} className='h-8.5 w-full rounded-nav bg-tile-track' />
          ))}
        </div>
      </TileSide>
      <TileSheet
        title={
          <span className={SHEET_TITLE}>
            <Skeleton className='h-lh w-40' />
          </span>
        }
        description={<span className='block min-h-lh' />}
      >
        <ReadSheet state={{ kind: 'pending' }} subject='낙찰한 공고'>
          {() => null}
        </ReadSheet>
      </TileSheet>
    </TileFull>
  );
}

function WinnerSheet({ picked }: { readonly picked: FullRank }) {
  const state = useWinners(picked.supplierPartyId);
  const winner = state.kind === 'ready' ? state.value.winner : undefined;
  return (
    <TileSheet
      title={
        <span className={SHEET_TITLE}>
          <span className='tabular-nums'>
            {picked.name} {formatCount(picked.count)}
          </span>
          <FirmPageLink supplierPartyId={picked.supplierPartyId} />
        </span>
      }
      // 받는 동안에도 한 줄 높이를 지켜 표가 밀리지 않는다.
      description={
        <Refreshing active={state.kind === 'ready' && state.refreshing}>
          <span className='block min-h-lh'>{medianText(winner)}</span>
        </Refreshing>
      }
    >
      <ReadSheet state={state} subject='낙찰한 공고'>
        {({ winner: ready }) =>
          ready === undefined || ready.auctions.length === 0 ? (
            <EmptyNote>이 기간에는 낙찰한 공고가 없어요.</EmptyNote>
          ) : (
            // 업체를 바꾸면 새 표를 앞에서부터 나눠 붙인다.
            <WinnerTable key={ready.supplierPartyId} auctions={ready.auctions} />
          )
        }
      </ReadSheet>
    </TileSheet>
  );
}

function FirmPageLink({ supplierPartyId }: { readonly supplierPartyId: string }) {
  const { firmPages } = useBoardScope();
  if (!firmPages) return null;
  return (
    <Link
      href={buildFirmRoute({ supplierPartyId })}
      className={buttonVariants({ variant: 'secondary', size: 'sm' })}
    >
      업체 보기
      <Icons.chevronRight aria-hidden />
    </Link>
  );
}
