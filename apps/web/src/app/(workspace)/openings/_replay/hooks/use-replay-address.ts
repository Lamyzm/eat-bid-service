/**
 * @module 책임: 다시 보는 공고를 주소의 `auction`으로 읽고 바꾼다. 하루 그림에서 열면 방문 기록을 한 칸 쌓고 닫으면 그 칸을 지운다. 링크가 한 번만 쓰는 값(바로 재생,
 * 공고의 시도)은 읽은 뒤 주소에서 지워, 새로고침하면 같은 지역의 결과 장면이 열린다(PDR-0040 결정 6·10).
 */
'use client';

import { useCallback, useEffect, useState } from 'react';

import { useOpeningsSearch } from '@/app/(workspace)/openings/_hooks/use-openings-search';
import { REPLAY_SEARCH_KEY } from '@/app/(workspace)/openings/_utils/openings-search';
import { useCloseOnBack } from '@/shared/lib/use-close-on-back';
import { historyBack, urlBehind } from '@/shared/lib/visit-history';
import { createTileHistory } from '@/shared/ui/expand-board/tile-history';

import { isDayBehind, replayInAddress } from '../utils/replay-address';

export interface ReplayAddress {
  readonly auctionId: string | null;
  /** 링크가 처음부터 재생하라고 했다. */
  readonly autoplay: boolean;
  /** 열려 있으면 그 자리에서 다른 공고로 바꾼다. */
  readonly open: (auctionId: string) => void;
  readonly close: () => void;
}

/** 지금 보는 날과 지역이다. 주소를 남에게 주어도 같은 공고가 열리게 공고와 함께 적는다. */
interface Place {
  readonly day: string;
  readonly area: string;
}

export function useReplayAddress({ day, area }: Place): ReplayAddress {
  const { search, setSearch } = useOpeningsSearch();
  const { auction: auctionId, play, near } = search;
  const [history] = useState(() =>
    createTileHistory<Place & { readonly auction: string }>({
      write: (opened, mode) => setSearch(opened ?? { auction: null }, { history: mode }),
      back: historyBack,
      current: replayInAddress,
      closedBehind: () => isDayBehind(urlBehind(), window.location.href)
    })
  );
  useCloseOnBack(REPLAY_SEARCH_KEY, auctionId !== null, () => void setSearch({ auction: null }));

  const [played, setPlayed] = useState<string | null>(null);
  const playing = play === null ? played : auctionId;
  const kept = auctionId === null ? null : playing;
  if (kept !== played) setPlayed(kept);
  useEffect(() => {
    if (near !== null) void setSearch({ play: null, near: null, day, area });
    else if (play !== null) void setSearch({ play: null });
  }, [play, near, day, area, setSearch]);

  const open = useCallback(
    (id: string) => {
      setPlayed(null);
      history.open({ day, area, auction: id });
    },
    [history, day, area]
  );
  const close = useCallback(() => {
    setPlayed(null);
    void history.close();
  }, [history]);
  return { auctionId, autoplay: auctionId !== null && kept === auctionId, open, close };
}
