/**
 * @module 책임: `eatbid 값이었다면 낙찰` 칸에서 고른 달을 주소(`m`)에서 읽고 바꾼다. 결과 화면에 다녀와도 고른 달이 남는다. 비교한 공고가 없는 달이거나 1년 밖의 달이면 고르지
 * 않은 것으로 읽는다.
 */
'use client';

import { parseAsString, useQueryState } from 'nuqs';
import { useCallback } from 'react';

import { useBoard } from '@/shared/ui/expand-board/expand-board';

import type { ReplayWins } from '../utils/present-missed';
import { MISSED_TILE } from '../utils/tile';

type Month = ReplayWins['months'][number];

export interface PickedMonth {
  /** 고르지 않았으면 null이고, 칸은 1년을 보인다. */
  readonly picked: Month | null;
  readonly pickMonth: (month: string | null) => void;
}

function useAskedMonth() {
  const [asked, setAsked] = useQueryState('m', parseAsString);
  const pickMonth = useCallback((month: string | null) => void setAsked(month), [setAsked]);
  return { asked, pickMonth };
}

export function usePickedMonth(months: readonly Month[]): PickedMonth {
  const { asked, pickMonth } = useAskedMonth();
  const picked = months.find(({ month, figures }) => month === asked && figures.compared > 0);
  return { picked: picked ?? null, pickMonth };
}

/** 접은 칸의 곡선에서 달을 누르면 그달을 고르고 칸을 연다. */
export function useOpenMonth(): (month: string) => void {
  const { pickMonth } = useAskedMonth();
  const { open } = useBoard();
  return useCallback(
    (month: string) => {
      pickMonth(month);
      open(MISSED_TILE.id);
    },
    [pickMonth, open]
  );
}
