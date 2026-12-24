/** @module 책임: 넣은 값과 방식 값을 견줄 공고를 읽는다. `아깝게` 칸의 점 그림과 같은 응답이라 한쪽을 펼쳤으면 다시 부르지 않는다. */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { ResultAuctionRowWire, ValueMethod } from '@eatbid/contracts/api/v1/me';

import { resultBoardQueries } from '@/api/account';

import { useReadState } from '@/app/(workspace)/results/_hooks/use-read-state';
import { useResultScope } from '@/app/(workspace)/results/_hooks/use-result-scope';
import type { ReadState } from '@/app/(workspace)/results/_utils/read-state';
import { valueNotices, type ValueNotice } from '../utils/value-dots';

const NONE: readonly ValueNotice[] = [];

export interface ValueRead {
  readonly notices: readonly ValueNotice[];
  /** 넣은 공고 수와, 그 가운데 서버가 점으로 보낸 최근 공고 수다. 앞이 크면 뒤만 견준 것이다. */
  readonly entered: number;
  readonly read: number;
}

export function useValueNotices(method: ValueMethod): ReadState<ValueRead> {
  const { owner, scope } = useResultScope();
  const state = useReadState(useQuery(resultBoardQueries.periods(owner, scope, 'points')));
  const points = state.kind === 'ready' ? state.value.response.points : undefined;
  const notices = useMemo(
    () => (points === undefined ? NONE : valueNotices(points, method)),
    [points, method]
  );
  if (state.kind !== 'ready') return state;
  return {
    ...state,
    value: { notices, entered: points?.total ?? 0, read: points?.rows.length ?? 0 }
  };
}

/** 공고의 기관 이름을 읽는다. 읽는 중이면 null이고, 읽지 못한 공고는 빠져 있다. */
export function useNoticeNames(
  auctionIds: readonly string[]
): ReadonlyMap<string, ResultAuctionRowWire['organization']['label']> | null {
  const { owner, scope } = useResultScope();
  const state = useReadState(
    useQuery({
      ...resultBoardQueries.byId(owner, scope, auctionIds),
      enabled: auctionIds.length > 0
    })
  );
  if (state.kind === 'pending') return null;
  const rows = state.kind === 'ready' ? state.value.response.rows : [];
  return new Map(rows.map((row) => [row.auctionId, row.organization.label]));
}
