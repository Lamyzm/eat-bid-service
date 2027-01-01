/**
 * @module 책임: 고객이 있는 지역·품목을 자리 목록에서 읽는다. 읽지 못하면 비운 채 다시 읽을 길을 함께 준다. 업체 목록은 그것 없이도 쓸 수 있다(#1676).
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { operatorQueries } from '@/api/operator';

import { occupiedPlaces, type OccupiedPlaces } from '../utils/find-view';

const NONE: OccupiedPlaces = new Map();

export interface OccupiedRead {
  readonly reading: boolean;
  readonly places: OccupiedPlaces;
  /** 읽지 못했을 때만 있다. */
  readonly retry: (() => void) | null;
}

export function useOccupiedPlaces(): OccupiedRead {
  const query = useQuery(operatorQueries.seatBoard());
  const response = query.data?.kind === 'seats' ? query.data.response : null;
  const places = useMemo(() => (response === null ? NONE : occupiedPlaces(response)), [response]);
  return {
    reading: query.isPending,
    places,
    retry: query.isLoadingError ? () => void query.refetch() : null
  };
}
