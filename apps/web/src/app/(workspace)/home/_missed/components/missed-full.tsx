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

import { Refreshing } from '@/app/(workspace)/home/_components/refreshing';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { useMethods, usePrepareMethod, type MethodAuctions } from '../hooks/use-methods';
import {
  countedFrom,
  methodRows,
  pairBars,
  shownFigures,
  wouldWinTitle,
  type ShownFigures
} from '../utils/present-methods';
import { AuctionsSheet } from './auctions-sheet';
import { MethodTable, MethodTableSkeleton } from './method-table';
import { MissedTotal } from './missed-total';
import { PairBars } from './pair-bars';

type ReplayWins = Extract<MyHomeV2Response['replayWins'], { kind: 'counted' }>;

export default function MissedFull({
  wins,
  winsRefreshing
}: {
  readonly wins: ReplayWins;
  /** 홈의 숫자가 아직 앞 사업장의 것이다. */
  readonly winsRefreshing: boolean;
}) {
  const [method, setMethod] = useState<ValueMethod>('selected');
  const prepare = usePrepareMethod();
  const { response, refreshing, listed } = useMethods(method);
  const shown = shownFigures(wins, response, method);
  return (
    <TileFull>
      {/* 방식 숫자를 받기 전에는 홈의 숫자를 보이므로, 홈이 새로 읽는 동안에는 함께 흐리다. */}
      <Refreshing active={refreshing || (response === null && winsRefreshing)}>
        <TileSide description={<HowCounted shown={shown} />}>
          <MissedTotal figures={shown.figures} />
          <PairBars bars={pairBars(shown.months)} method={shown.method} />
          {response === null ? null : (
            <MethodTable
              rows={methodRows(response)}
              picked={method}
              onPick={setMethod}
              onIntent={prepare}
            />
          )}
          {response === null && listed.kind === 'pending' ? (
            <MethodTableSkeleton figures={wins.figures} />
          ) : null}
        </TileSide>
      </Refreshing>
      <Refreshing active={listed.kind === 'ready' && listed.refreshing}>
        <MethodSheet method={method} listed={listed} />
      </Refreshing>
    </TileFull>
  );
}

function MethodSheet({
  method,
  listed
}: {
  /** 고른 방식이다. 목록을 받은 뒤에는 목록이 말하는 방식을 쓴다. */
  readonly method: ValueMethod;
  readonly listed: ReadState<MethodAuctions>;
}) {
  switch (listed.kind) {
    case 'pending':
      return (
        <TileSheet title={<Skeleton className='h-7 w-40' />}>
          <Skeleton className='h-80 w-full' />
        </TileSheet>
      );
    case 'failed':
      return (
        <TileSheet title={wouldWinTitle(method)}>
          <ReadFailure subject='공고' onRetry={listed.retry} />
        </TileSheet>
      );
    case 'ready':
      return <AuctionsSheet key={listed.value.method} listed={listed.value} />;
  }
}

/** 어느 공고에서 셌는지는 늘 한 줄로 보인다. 방식 이름은 옆이 넓을 때, 어떻게 셌는지는 위아래가 넉넉할 때 함께 쓴다 — 방식 표도 이름과 공고 수를 말한다. */
function HowCounted({ shown: { fromMonth, method, figures } }: { readonly shown: ShownFigures }) {
  const { short, full } = countedFrom(fromMonth, method, figures);
  return (
    <>
      <p data-slot='counted-short'>{short}</p>
      <p data-slot='counted-full'>{full}</p>
      <p data-slot='how-counted'>
        다른 업체가 넣은 값은 그대로 두고 내 값만 바꿔 순위를 다시 계산했어요
      </p>
    </>
  );
}
