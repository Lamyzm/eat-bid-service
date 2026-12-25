/** @module 책임: 개찰일 목록과 개찰 하루의 query key와 queryOptions를 소유한다. 하루는 스스로 다시 읽지 않는다. 새 결과는 화면이 물어 받는다(PDR-0040 결정 7). */
import { queryOptions } from '@tanstack/react-query';

import { queryFreshness, queryKeep } from '@/shared/lib/time-policy';
import type { ContractRequest } from '../_transport/request-contract';
import { getOpeningDayWith, listOpeningDaysWith, type OpeningDayInput } from './opening-days';

const WHOLE_COUNTRY = 'all';

export const openingDayQueryKeys = {
  all: () => ['opening-days'] as const,
  list: () => [...openingDayQueryKeys.all(), 'list'] as const,
  day: ({ day, sido }: OpeningDayInput) =>
    [...openingDayQueryKeys.all(), 'day', day, sido ?? WHOLE_COUNTRY] as const
};

export function createOpeningDayQueries(request: ContractRequest) {
  return {
    /** 날마다의 공고 수와 낙찰이 나온 수다. 달력, 날짜 화살표와 `새 결과 N건`이 이 목록 하나를 쓴다. */
    list() {
      return queryOptions({
        queryKey: openingDayQueryKeys.list(),
        queryFn: ({ signal }) => listOpeningDaysWith(request, { signal }),
        staleTime: queryFreshness.standard
      });
    },
    /** 공고를 보고 돌아왔을 때 보던 그림이 그대로 있도록 화면을 떠나도 한동안 남긴다. */
    day(input: OpeningDayInput) {
      return queryOptions({
        queryKey: openingDayQueryKeys.day(input),
        queryFn: ({ signal }) => getOpeningDayWith(request, { ...input, signal }),
        staleTime: queryFreshness.openingDay,
        gcTime: queryKeep.openingDay
      });
    }
  };
}
