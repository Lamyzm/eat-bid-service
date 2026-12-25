/** @module 책임: 공고를 누르면 갈 곳을 정한다. 다시 볼 수 있는 공고는 이 화면에서 열고, 나머지와 좁은 창은 공고 상세로 간다(PDR-0040 결정 6). */
'use client';

import { useMemo } from 'react';

import { buildAuctionRoute, type AuctionRoute } from '@/routing/auction';
import type { OpeningsRoute } from '@/routing/openings';

import type { OpeningNotice } from '../_utils/opening-notice';
import { isReplayable } from '../_utils/replayable';

export interface NoticeLinks {
  readonly routeOf: (notice: OpeningNotice) => AuctionRoute | OpeningsRoute;
  /** 이 화면에서 열었으면 참이다. 거짓이면 부른 쪽이 `routeOf`로 옮긴다. */
  readonly openHere: (notice: OpeningNotice) => boolean;
}

/** @param replayRoute 다시 보기가 서지 못하는 창이면 null이다. */
export function useNoticeLinks(
  replayRoute: ((auctionId: string) => OpeningsRoute) | null,
  onReplay: (auctionId: string) => void
): NoticeLinks {
  return useMemo(
    () => ({
      routeOf: (notice) =>
        replayRoute !== null && isReplayable(notice)
          ? replayRoute(notice.auctionId)
          : buildAuctionRoute({ auctionId: notice.auctionId }),
      openHere: (notice) => {
        if (replayRoute === null || !isReplayable(notice)) return false;
        onReplay(notice.auctionId);
        return true;
      }
    }),
    [replayRoute, onReplay]
  );
}
