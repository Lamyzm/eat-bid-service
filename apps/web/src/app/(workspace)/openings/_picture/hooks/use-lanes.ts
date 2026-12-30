/**
 * @module 책임: 하루의 공고를 그림의 줄로 바꾼다. 줄이 넓어 넣은 순서를 옆으로 펼 수 있는 날에는 그 공고들의 명단을 받아 함께 넣는다. 명단이 늦거나 실패하면 순서
 * 없는 그림을 그대로 둔다.
 */
'use client';

import { skipToken, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { auctionQueries } from '@/api/auctions';
import { useAccountBusinesses } from '@/app/(workspace)/openings/_hooks/use-account-businesses';
import type { DayView } from '@/app/(workspace)/openings/_utils/day-view';

import { laneGroups, type LaneGroup } from '../utils/lanes';
import { isSpread, pitchOf } from '../utils/layout';
import { rostersInOrder } from '../utils/rosters';

/** 한 번에 받는 명단 수의 한계다(계약). 이보다 많은 날은 줄이 좁아 순서를 펴지 못한다. */
const MAX_ROSTERS = 48;

export interface Lanes {
  readonly groups: readonly LaneGroup[];
  /** 다른 업체를 막대가 아니라 넣은 순서대로의 점으로 그린다. */
  readonly spread: boolean;
}

/** @param width 그림 자리의 너비(rem)다. 아직 재지 않았으면 null이다. */
export function useLanes(view: DayView, width: number | null): Lanes {
  const { businessOf } = useAccountBusinesses();
  const { items, groups } = view;
  const wide =
    width !== null &&
    items.length > 0 &&
    items.length <= MAX_ROSTERS &&
    isSpread({
      unit: 1,
      pitch: pitchOf(
        width * 16,
        1,
        groups.map((group) => group.items.length)
      )
    });
  // 명단을 받지 않는 날에는 key에 공고를 담지 않는다. 2,000건이 넘는 날에는 훑을 때마다 그 id를 모두 읽어 key를 만든다.
  const ids = useMemo(
    () => (wide ? items.map(({ notice }) => notice.auctionId).toSorted() : []),
    [wide, items]
  );
  const query = auctionQueries.rosters(ids);
  const { data } = useQuery({ ...query, queryFn: wide ? query.queryFn : skipToken });
  const rosters = useMemo(
    () => (wide && data !== undefined ? rostersInOrder(data.rosters, items, businessOf) : null),
    [wide, data, items, businessOf]
  );
  const lanes = useMemo(() => laneGroups(view, rosters), [view, rosters]);
  return { groups: lanes, spread: wide };
}
