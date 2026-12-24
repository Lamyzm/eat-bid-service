/** @module 책임: 고른 공고의 학교에서 지난 1년 동안 있었던 두 기록 — 같은 하한율로 낙찰된 공고, 자주 넣는 업체 — 을 읽는다. 줄을 빠르게 옮기는 동안에는 읽지 않는다. */
'use client';

import { skipToken, useQuery } from '@tanstack/react-query';
import type {
  OrganizationBiddersV1Response,
  OrganizationRoundsV1Response
} from '@eatbid/contracts/api/v1/organizations';
import type { ElapsedMilliseconds } from '@eatbid/domain';
import { useEffect, useState } from 'react';

import type { OpenAuction } from '@/api/auctions';
import { organizationQueries } from '@/api/organizations';
import { settleWait } from '@/shared/lib/time-policy';

import type { ReadState } from '@/app/(workspace)/work/_utils/read-state';

const SETTLED: ElapsedMilliseconds = settleWait.row;

/** 방향키로 줄을 훑는 동안 학교마다 두 번씩 묻지 않게, 멈춘 뒤의 공고만 돌려준다. 처음 연 공고는 기다리지 않는다. */
export function useSettled(notice: OpenAuction): OpenAuction {
  const [settled, setSettled] = useState(notice);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(notice), SETTLED);
    return () => clearTimeout(timer);
  }, [notice]);
  return settled;
}

/** null은 학교나 하한율을 몰라 물을 수 없거나, 서버가 그 학교를 모르는 때다. 기록이 0건인 것과 다르다. */
export function usePastRounds(
  organizationId: string | null,
  floorRate: string | null
): ReadState<OrganizationRoundsV1Response | null> {
  const asked = organizationId !== null && floorRate !== null;
  const options = organizationQueries.rounds({
    organizationId: organizationId ?? '',
    period: '12m',
    ...(floorRate === null ? {} : { floorRate })
  });
  const query = useQuery({ ...options, queryFn: asked ? options.queryFn : skipToken });
  if (!asked) return { kind: 'ready', value: null, refreshing: false };
  if (query.data === undefined)
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  return {
    kind: 'ready',
    value: query.data.kind === 'rounds' ? query.data.response : null,
    refreshing: false
  };
}

export function useBidders(
  organizationId: string | null
): ReadState<OrganizationBiddersV1Response | null> {
  const options = organizationQueries.bidders(organizationId ?? '');
  const query = useQuery({
    ...options,
    queryFn: organizationId === null ? skipToken : options.queryFn
  });
  if (organizationId === null) return { kind: 'ready', value: null, refreshing: false };
  if (query.data === undefined)
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  return {
    kind: 'ready',
    value: query.data.kind === 'bidders' ? query.data.response : null,
    refreshing: false
  };
}
