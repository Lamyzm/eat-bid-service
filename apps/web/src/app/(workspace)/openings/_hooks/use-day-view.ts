/** @module 책임: 받은 하루 짝을 고른 범위와 순서의 그림·표 재료로 바꾼다. 머리와 그림 자리가 같은 재료를 쓰게 한 번만 계산한다. */
'use client';

import { useMemo } from 'react';

import type { DayBody } from '../_utils/day-body';
import { dayView, type DaySort, type DayView, type DayWho } from '../_utils/day-view';
import { myNotices } from '../_utils/my-notices';
import { openingNotices } from '../_utils/opening-notice';
import { useAccountBusinesses } from './use-account-businesses';

export interface ShownDay {
  readonly view: DayView;
  /** 고른 지역에서 내가 넣은 공고 수다. 그림에 없는 공고도 센다. */
  readonly mineCount: number;
}

export function useDayView(
  body: DayBody | null,
  {
    who,
    sort,
    businessIds
  }: {
    readonly who: DayWho;
    readonly sort: DaySort;
    readonly businessIds: readonly string[];
  }
): ShownDay | null {
  const { nameOf } = useAccountBusinesses();
  const opening = body?.opening ?? null;
  const rows = body?.mine.rows ?? null;
  const sido = body?.sido ?? null;
  const notices = useMemo(() => (opening === null ? null : openingNotices(opening)), [opening]);
  const my = useMemo(
    () => (rows === null ? null : myNotices(rows, businessIds, nameOf)),
    [rows, businessIds, nameOf]
  );
  return useMemo(() => {
    if (notices === null || my === null) return null;
    return {
      view: dayView(notices, my, { sido, who, sort }),
      mineCount: notices.filter(
        ({ auctionId, sidoId }) => my.has(auctionId) && (sido === null || sidoId === sido)
      ).length
    };
  }, [notices, my, sido, who, sort]);
}
