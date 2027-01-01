/** @module 책임: 펼친 `최근 1년` 칸을 잇는다. 왼쪽 숫자와 막대, 오른쪽 사업장 표가 고른 달 하나를 함께 따른다. */
'use client';

import { customerStateCopy } from '@eatbid/state-words';

import { NoBusinessNotice } from '@/entities/business/components/business-notices';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { ReadFull } from '@/app/(workspace)/auctions/[auctionId]/_components/read-full';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import type { YearView } from '../hooks/use-year-view';
import { useYearWins } from '../hooks/use-year-wins';
import { businessesTitle } from '../utils/business-years';
import { monthOf } from '../utils/year-wins';
import { YearSheet } from './year-sheet';
import { YearSide } from './year-side';

export default function ReplayFull({ view }: { readonly view: YearView }) {
  const { standing } = useStanding();
  return (
    <ReadFull state={useYearWins()} title={businessesTitle(null)}>
      {(wins) =>
        wins === null || standing === null ? (
          <NoBusiness />
        ) : (
          <TileFull>
            <YearSide wins={wins} name={standing.name} month={view.month} onPick={view.pickMonth} />
            <YearSheet
              view={view}
              standing={standing}
              month={monthOf(wins, view.month)?.month ?? null}
            />
          </TileFull>
        )
      }
    </ReadFull>
  );
}

function NoBusiness() {
  return (
    <TileFull>
      <TileSide>
        <TileNumber size='lead'>기록 없음</TileNumber>
        <p className='text-label text-tile-sub'>{customerStateCopy('block.no-business').title}</p>
      </TileSide>
      <TileSheet title={businessesTitle(null)}>
        <div className='grid h-full place-content-center'>
          <NoBusinessNotice />
        </div>
      </TileSheet>
    </TileFull>
  );
}
