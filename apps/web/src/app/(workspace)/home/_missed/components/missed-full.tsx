/**
 * @module 책임: 펼친 놓쳤지만 칸 — 왼쪽 방식마다의 숫자, 오른쪽 고른 방식이면 낙찰인 공고 — 를 잇는다. 고른 방식은 펼쳐 있는 동안만 사는 보기일 뿐이고
 * 투찰에 쓸 방식을 고르는 것이 아니다.
 */
'use client';

import type { ValueMethod } from '@eatbid/contracts/api/v1/me';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import { useState } from 'react';

import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Skeleton } from '@/shared/ui/skeleton';

import { useMethods, usePrepareMethod } from '../hooks/use-methods';
import { figuresOf, methodRows, pairBars } from '../utils/present-methods';
import { AuctionsSheet } from './auctions-sheet';
import { MethodTable, MethodTableSkeleton } from './method-table';
import { MissedTotal } from './missed-total';
import { PairBars } from './pair-bars';

type ReplayWins = Extract<MyHomeV2Response['replayWins'], { kind: 'counted' }>;

export default function MissedFull({ wins }: { readonly wins: ReplayWins }) {
  const [method, setMethod] = useState<ValueMethod>('selected');
  const prepare = usePrepareMethod();
  const state = useMethods(method);
  switch (state.kind) {
    case 'pending':
      return (
        <TileFull>
          <TileSide description={<HowCounted />}>
            <MissedTotal figures={wins.figures} />
            <PairBars bars={pairBars(wins.months)} method={method} />
            <MethodTableSkeleton figures={wins.figures} />
          </TileSide>
          <TileSheet title={<Skeleton className='h-7 w-40' />}>
            <Skeleton className='h-80 w-full' />
          </TileSheet>
        </TileFull>
      );
    case 'failed':
      return (
        <TileFull>
          <TileSide description={<HowCounted />}>
            <MissedTotal figures={wins.figures} />
            <PairBars bars={pairBars(wins.months)} method={method} />
          </TileSide>
          <TileSheet title='낙찰인 공고'>
            <ReadFailure subject='공고' onRetry={state.retry} />
          </TileSheet>
        </TileFull>
      );
    case 'ready': {
      const { response, listed } = state.value;
      const { figures, months } = figuresOf(response, method);
      return (
        <TileFull>
          <TileSide description={<HowCounted />}>
            <MissedTotal figures={figures} />
            <PairBars bars={pairBars(months)} method={method} />
            <MethodTable
              rows={methodRows(response)}
              picked={method}
              onPick={setMethod}
              onIntent={prepare}
            />
          </TileSide>
          <AuctionsSheet key={listed.method} listed={listed} />
        </TileFull>
      );
    }
  }
}

function HowCounted() {
  return (
    <span data-slot='how-counted'>
      다른 업체가 넣은 값은 그대로 두고 내 값만 바꿔 등수를 매겼어요
    </span>
  );
}
