/** @module 책임: 펼친 1위 업체 칸 — 왼쪽 달마다 누적 선과 달 고르기, 오른쪽 고른 달까지의 순위 — 을 잇는다. 고른 달과 업체는 펼쳐 있는 동안만 산다. 처음에는 접은
 * 칸에서 누른 업체나 1위를 고른다. */
'use client';

import { useMemo, useState } from 'react';

import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Skeleton } from '@/shared/ui/skeleton';

import { Refreshing } from '@/app/(workspace)/home/_components/refreshing';
import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import { monthTitle } from '@/app/(workspace)/home/_utils/kst-text';
import { useRace } from '../hooks/use-race';
import { useRaceRanking } from '../hooks/use-ranking';
import { ownRanks, pickedFirm, raceBars, raceLines, type RaceRanking } from '../utils/present-race';
import { RaceChart } from './race-chart';
import { RaceControls } from './race-controls';
import { RankSheet } from './rank-sheet';

export default function RankFull({
  firstPick
}: {
  /** 접은 칸에서 눌러 온 업체다. */
  readonly firstPick: string | null;
}) {
  const state = useRaceRanking();
  switch (state.kind) {
    case 'pending':
      return (
        <TileFull>
          <TileSide>
            <Skeleton className='min-h-0 flex-1 bg-tile-track' />
          </TileSide>
          <TileSheet title={<Skeleton className='h-7 w-44' />}>
            <Skeleton className='h-80 w-full' />
          </TileSheet>
        </TileFull>
      );
    case 'failed':
      return (
        <TileFull>
          <TileSide>{null}</TileSide>
          <TileSheet title='누적 순위'>
            <ReadFailure subject='순위' onRetry={state.retry} />
          </TileSheet>
        </TileFull>
      );
    case 'ready':
      return (
        <RaceBoard ranking={state.value} refreshing={state.refreshing} firstPick={firstPick} />
      );
  }
}

function RaceBoard({
  ranking,
  refreshing,
  firstPick
}: {
  readonly ranking: RaceRanking;
  readonly refreshing: boolean;
  readonly firstPick: string | null;
}) {
  const { response, cumulative } = ranking;
  const { businesses } = useHomeBusinesses();
  const race = useRace(cumulative.months.length);
  const [pickedId, setPickedId] = useState(firstPick);
  const picked = pickedFirm(ranking, pickedId);
  const mine = useMemo(
    () =>
      new Set(
        businesses.flatMap(({ supplierPartyId }) =>
          supplierPartyId === null ? [] : [supplierPartyId]
        )
      ),
    [businesses]
  );
  const months = cumulative.months.map((entry) => entry.month);
  const lines = raceLines(cumulative, race.at, picked, mine);
  return (
    <TileFull>
      <Refreshing active={refreshing}>
        <TileSide description={`${monthTitle(response.fromMonth)}부터 내가 넣은 공고 기준이에요`}>
          <RaceChart months={months.length} lines={lines} />
          <RaceControls
            months={months}
            race={race}
            hasMine={lines.some((line) => line.role === 'mine')}
          />
        </TileSide>
        <RankSheet
          month={months[race.at] ?? response.throughMonth}
          bars={raceBars(cumulative, race.at)}
          picked={picked}
          onPick={setPickedId}
          own={ownRanks(cumulative, race.at, response.businesses, businesses)}
        />
      </Refreshing>
    </TileFull>
  );
}
