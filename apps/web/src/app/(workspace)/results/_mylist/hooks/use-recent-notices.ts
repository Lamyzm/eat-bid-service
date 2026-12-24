/** @module 책임: 고른 기간에 넣은 공고의 첫 쪽(개찰 늦은 순)을 읽어 접은 칸이 고를 상태로 돌려준다. 거름과 찾기는 펼친 칸의 조회가 맡는다. */
'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import type { ResultAuctionRowWire } from '@eatbid/contracts/api/v1/me';

import { resultBoardQueries } from '@/api/account';
import { useReadState } from '@/app/(workspace)/results/_hooks/use-read-state';
import { useResultScope } from '@/app/(workspace)/results/_hooks/use-result-scope';
import type { ReadState } from '@/app/(workspace)/results/_utils/read-state';
import { FIRST_LIST } from '../utils/first-list';

export function useRecentNotices(): ReadState<readonly ResultAuctionRowWire[]> {
  const { owner, scope } = useResultScope();
  const { data, isError, isPlaceholderData, refetch } = useInfiniteQuery(
    resultBoardQueries.auctions(owner, scope, FIRST_LIST)
  );
  const state = useReadState({ data: data?.pages[0], isError, isPlaceholderData, refetch });
  return state.kind === 'ready' ? { ...state, value: state.value.response.rows } : state;
}
