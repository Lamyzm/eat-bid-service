/**
 * @module 책임: 기준 사업장 한 곳의 최근 1년과, 펼친 칸의 표가 쓰는 내 사업장마다의 최근 1년을 읽는다. 둘은 같은 열쇠로 읽어, 표에서 사업장을 바꾸면 왼쪽 숫자가 기다리지 않고
 * 바뀐다.
 */
'use client';

import { keepPreviousData, useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { resultBoardQueries, type MyValueMethodWinsRead } from '@/api/account';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import {
  mapRead,
  readOf,
  type ReadState
} from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import { yearWinsOf, type YearWins } from '../utils/year-wins';

function useYearQuery(): (businessId: string) => ReturnType<typeof resultBoardQueries.methods> {
  const { scope, reads } = useAuctionScope();
  return (businessId) =>
    resultBoardQueries.methods(scope, { ...reads.year, businessIds: [businessId] }, 'span');
}

/** 그사이 사업장이 빠졌으면(403) 목록이 낡은 것이라, 못 읽은 것과 같이 말한다. */
function yearRead(query: UseQueryResult<MyValueMethodWinsRead>): ReadState<YearWins> {
  const read = readOf(query);
  if (read.kind !== 'ready') return read;
  if (read.value.kind === 'forbidden') return { kind: 'failed', retry: () => void query.refetch() };
  return { ...read, value: yearWinsOf(read.value.response) };
}

/** 등록한 사업장이 없으면 값이 null이다. */
export function useYearWins(): ReadState<YearWins | null> {
  const { standing, registered } = useStanding();
  const yearOf = useYearQuery();
  const query = useQuery({
    ...yearOf(standing?.businessId ?? ''),
    // 사업장 없이 물으면 계정 전체를 센 답이 온다.
    enabled: standing !== null,
    placeholderData: keepPreviousData
  });
  return standing === null ? mapRead(registered, () => null) : yearRead(query);
}

/** 사업장 차례와 같고, 아직 받지 못한 곳은 null이다. 한 곳이라도 못 읽으면 실패이고, 다시 시도는 못 읽은 곳만 부른다. */
export function useBusinessYears(
  businesses: readonly OwnBusiness[]
): Exclude<ReadState<readonly (YearWins | null)[]>, { kind: 'pending' }> {
  const yearOf = useYearQuery();
  const reads = useQueries({
    queries: businesses.map(({ businessId }) => yearOf(businessId))
  }).map(yearRead);
  const failed = reads.flatMap((read) => (read.kind === 'failed' ? [read] : []));
  if (failed.length > 0)
    return { kind: 'failed', retry: () => failed.forEach(({ retry }) => retry()) };
  return {
    kind: 'ready',
    value: reads.map((read) => (read.kind === 'ready' ? read.value : null)),
    refreshing: false
  };
}
