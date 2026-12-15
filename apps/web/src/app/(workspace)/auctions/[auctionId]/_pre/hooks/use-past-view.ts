/**
 * @module 책임: 지난 낙찰 판의 탭(`지난 낙찰`·`낙찰 업체`)을 주소에 두고, 판이 넓어져 낙찰 업체가 셋째 칸에 늘 보이면 탭을 `지난 낙찰`로 돌린다.
 * 넓은 판에서는 `낙찰 업체` 탭이 숨으므로 그 탭에 머문 채면 고른 탭이 없는 화면이 된다.
 */
'use client';

import { useQueryState } from 'nuqs';
import { useEffect } from 'react';

import {
  auctionSearchParsers,
  type PastView
} from '@/app/(workspace)/auctions/[auctionId]/_utils/auction-search';

export function usePastView(wide: boolean) {
  const [view, setView] = useQueryState('view', {
    ...auctionSearchParsers.view,
    history: 'replace'
  });
  useEffect(() => {
    if (wide && view === 'winners') void setView('past');
  }, [wide, view, setView]);
  return {
    view: wide ? ('past' as PastView) : view,
    setView: (next: PastView) => void setView(next)
  };
}
