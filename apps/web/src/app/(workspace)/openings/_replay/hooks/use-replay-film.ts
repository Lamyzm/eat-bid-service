/**
 * @module 책임: 고른 공고의 명단과 예비가격을 받아 다시 보기 한 편과 재생기를 만든다. 사업장을 바꿔 이름만 달라지면 재생하던 자리를 지키고, 공고가 바뀌면 새로
 * 시작한다.
 */
'use client';

import { useQuery, skipToken } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { auctionQueries } from '@/api/auctions';
import { useAccountBusinesses } from '@/app/(workspace)/openings/_hooks/use-account-businesses';
import type { ReplayItem } from '@/app/(workspace)/openings/_utils/replayable';

import { Player } from '../utils/player';
import { replayOf, type Replay } from '../utils/replay-model';
import type { Film } from '../utils/replay-picture';
import { timelineOf } from '../utils/timeline';

export type FilmRead =
  | { readonly kind: 'pending' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | { readonly kind: 'ready'; readonly film: Film };

const NO_AUCTION = '0';

/** @param takes 처음부터 재생하라고 한 횟수다. 늘어날 때마다 새로 재생하고, 0이면 결과 장면을 연다. */
export function useReplayFilm(item: ReplayItem | null, takes: number): FilmRead {
  const { businessOf } = useAccountBusinesses();
  const query = auctionQueries.rosterWithDraw(item?.notice.auctionId ?? NO_AUCTION);
  const { data, isError, refetch } = useQuery({
    ...query,
    queryFn: item === null ? skipToken : query.queryFn
  });
  const replay = useMemo(
    () =>
      item === null || data === undefined ? null : replayOf({ ...item, roster: data, businessOf }),
    [item, data, businessOf]
  );
  const player = usePlayerOf(replay, takes);
  const film = useMemo(
    () => (replay === null || player === null ? null : { replay, player }),
    [replay, player]
  );
  if (film !== null) return { kind: 'ready', film };
  // 명단은 왔는데 예정가격이나 하한이 없으면 다시 볼 수 없다. 하루 본문과 어긋난 것이라 다시 읽게 한다.
  if (isError || data !== undefined) return { kind: 'failed', retry: () => void refetch() };
  return { kind: 'pending' };
}

function usePlayerOf(replay: Replay | null, takes: number): Player | null {
  const [held, setHeld] = useState<{ readonly key: string; readonly player: Player } | null>(null);
  if (replay === null) {
    if (held !== null) setHeld(null);
    return null;
  }
  const story = {
    bidCount: replay.bids.length,
    withDraw: replay.draw !== null,
    awarded: replay.winner !== null
  };
  const key = [replay.auctionId, takes, story.bidCount, story.withDraw, story.awarded].join();
  if (held?.key === key) return held.player;
  const player = new Player(timelineOf(story), { fromStart: takes > 0 });
  setHeld({ key, player });
  return player;
}
