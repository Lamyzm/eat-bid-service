/** @module 책임: 이 화면에서 지금 다시 보는 공고와, 다른 공고를 열고 닫는 길을 하나로 묶어 제목 줄과 그림 자리에 준다. */
'use client';

import { useCallback } from 'react';

import type { DayView, DayWho } from '@/app/(workspace)/openings/_utils/day-view';
import { buildOpeningsRoute, type OpeningsRoute } from '@/routing/openings';

import { useReplayAddress, type ReplayAddress } from './use-replay-address';
import { useReplayRoom } from './use-replay-room';
import { useReplayTarget, type ReplayTarget } from './use-replay-target';

export interface ReplayVisit extends Omit<ReplayAddress, 'auctionId'> {
  readonly target: ReplayTarget | null;
  /** 새 탭으로 열 때의 주소다. 다시 보기가 서지 못하는 좁은 창이면 null이고 공고 상세를 연다. */
  readonly routeOf: ((auctionId: string) => OpeningsRoute) | null;
}

export function useReplay(
  view: DayView | null,
  {
    settled,
    day,
    sido,
    who,
    businessIds
  }: {
    /** 고른 날과 지역의 본문을 다 받았다. */
    readonly settled: boolean;
    readonly day: string;
    /** null이면 전국이다. */
    readonly sido: string | null;
    readonly who: DayWho;
    readonly businessIds: readonly string[];
  }
): ReplayVisit {
  const area = sido ?? 'all';
  const roomy = useReplayRoom();
  const { auctionId, takes, open, close } = useReplayAddress({ day, area });
  const target = useReplayTarget({ auctionId, close }, { view, settled, roomy });
  const routeOf = useCallback(
    (replay: string) => buildOpeningsRoute({ day, area, who, businessIds, replay }),
    [day, area, who, businessIds]
  );
  return {
    target,
    // 재생하라는 횟수는 연 공고의 것이다. 새 공고의 본문을 기다리는 동안 무대에 남은 앞 공고가 받으면 그 그림이 비워진다.
    takes: target === null ? 0 : takes,
    open,
    close,
    routeOf: roomy ? routeOf : null
  };
}
