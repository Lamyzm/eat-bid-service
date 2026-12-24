/** @module 책임: 고른 공고 한 건을 카드가 보일 상태로 읽는다. 이웃한 공고를 한 묶음으로 읽어, 옆 점으로 옮길 때 기다리지 않는다. */
'use client';

import { useQuery } from '@tanstack/react-query';

import { resultBoardQueries } from '@/api/account';

import { useReadState } from '@/app/(workspace)/results/_hooks/use-read-state';
import { useResultScope } from '@/app/(workspace)/results/_hooks/use-result-scope';
import { PICK_NOTE, type CardState } from '@/app/(workspace)/results/_utils/card-state';
import type { FullRow } from '../utils/full-plot';

/** 한 번에 읽는 공고 수다. 계약의 한도(120건)보다 작다. */
const CHUNK = 100;

export function useNearNotice(rows: readonly FullRow[], index: number): CardState {
  const { owner, scope } = useResultScope();
  const start = Math.floor(Math.max(0, index) / CHUNK) * CHUNK;
  const ids = rows.slice(start, start + CHUNK).map(({ auctionId }) => auctionId);
  const state = useReadState(
    useQuery({ ...resultBoardQueries.byId(owner, scope, ids), enabled: ids.length > 0 })
  );
  const auctionId = rows[index]?.auctionId;
  if (auctionId === undefined) return PICK_NOTE;
  switch (state.kind) {
    case 'pending':
    case 'failed':
      return state;
    case 'ready': {
      const row = state.value.response.rows.find((read) => read.auctionId === auctionId);
      return row === undefined ? PICK_NOTE : { kind: 'ready', row, refreshing: state.refreshing };
    }
  }
}
