/** @module 책임: 마감 전 공고와 최근 기록으로 이름을 찾지 못한 지역이 있을 때만 전국 지역을 읽는다. 못 읽으면 이름 없이 간다. */
'use client';

import type { NationalAreasV1Response } from '@eatbid/contracts/api/v1/analysis';
import { useQuery } from '@tanstack/react-query';

import { nationalAwardPointsQueries } from '@/api/analysis';
import { useIsHydrating } from '@/shared/lib/use-is-hydrating';

/** 이름만 쓰므로 공고가 가장 많이 잡히는 긴 기간을 묻는다. */
const PERIOD = '12m';

export function useNationwideAreas(isNeeded: boolean): {
  readonly isWaiting: boolean;
  readonly response: NationalAreasV1Response | null;
} {
  const isHydrating = useIsHydrating();
  const query = useQuery({ ...nationalAwardPointsQueries.areas(PERIOD), enabled: isNeeded });
  return {
    isWaiting: isNeeded && (isHydrating || query.isPending),
    response: isNeeded && !isHydrating ? (query.data ?? null) : null
  };
}
