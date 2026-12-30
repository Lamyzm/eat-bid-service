/** @module 책임: 접은 `넣은 공고`에서 누른 공고를 들고 칸을 연다. 접은 목록은 거르지 않은 것이라, 앞서 남긴 칩과 찾기와 점 그림을 비워 누른 공고가 펼친 표에 있게 한다. */
'use client';

import { useQueryStates } from 'nuqs';
import { useCallback } from 'react';

import { useTilePick, type TilePicked } from '@/shared/ui/expand-board/use-tile-pick';

import { boardSearchParsers } from '@/app/(workspace)/results/_utils/board-search';
import { MYLIST_TILE } from '../utils/tile';

const { f, q, s } = boardSearchParsers;
const LOOK = { f, q, s };

export function useNoticePick(): TilePicked {
  const { picked, pick } = useTilePick(MYLIST_TILE.id);
  const [, setLook] = useQueryStates(LOOK);
  return {
    picked,
    pick: useCallback(
      (auctionId: string) => {
        void setLook(null);
        pick(auctionId);
      },
      [setLook, pick]
    )
  };
}
