/**
 * @module 책임: 주소의 공고를 지금 보는 하루의 공고로 바꾸고 앞뒤 공고를 찾는다. 다시 볼 수 없는 공고와 좁은 창은 공고 상세로 보내고, 지금 목록에 없는 공고는 하루 그림으로
 * 돌아간다(PDR-0040 결정 6·15).
 */
'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo } from 'react';

import type { DayView } from '@/app/(workspace)/openings/_utils/day-view';
import { replayItems, type ReplayItem } from '@/app/(workspace)/openings/_utils/replayable';
import { buildAuctionRoute } from '@/routing/auction';

import type { ReplayAddress } from './use-replay-address';

export interface ReplayTarget {
  readonly item: ReplayItem;
  readonly previousId: string | null;
  readonly nextId: string | null;
}

export function useReplayTarget(
  { auctionId, close }: Pick<ReplayAddress, 'auctionId' | 'close'>,
  {
    view,
    settled,
    roomy
  }: {
    readonly view: DayView | null;
    /** 주소가 말하는 날과 지역의 본문을 다 받았다. 그 전에는 목록에 없다고 판단하지 않는다. */
    readonly settled: boolean;
    readonly roomy: boolean;
  }
): ReplayTarget | null {
  const router = useRouter();
  const items = useMemo(() => (view === null ? [] : replayItems(view)), [view]);
  const at =
    auctionId === null ? -1 : items.findIndex(({ notice }) => notice.auctionId === auctionId);
  const item = items[at] ?? null;

  const fate = fateOf();
  useEffect(() => {
    if (auctionId === null) return;
    if (fate === 'detail') router.replace(buildAuctionRoute({ auctionId }));
    else if (fate === 'day') close();
  }, [fate, auctionId, router, close]);

  const previousId = items[at - 1]?.notice.auctionId ?? null;
  const nextId = items[at + 1]?.notice.auctionId ?? null;
  const shown = fate === 'here' ? item : null;
  return useMemo(
    () => (shown === null ? null : { item: shown, previousId, nextId }),
    [shown, previousId, nextId]
  );

  function fateOf(): 'here' | 'detail' | 'day' | 'waiting' {
    if (auctionId === null) return 'here';
    if (!roomy) return 'detail';
    if (item !== null) return 'here';
    if (view === null || !settled) return 'waiting';
    const listed = view.hidden.some((bundle) =>
      bundle.items.some(({ notice }) => notice.auctionId === auctionId)
    );
    return listed ? 'detail' : 'day';
  }
}
