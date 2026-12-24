/** @module 책임: 분석 조회(조건 막대의 판 셋·전체 이력)의 query key 계층과 AbortSignal 전달 query 옵션을 소유한다. */
import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  skipToken
} from '@tanstack/react-query';
import type {
  AnalysisHistoryPopulation,
  AnalysisHistoryV1Response
} from '@eatbid/contracts/api/v1/analysis';

import type { ContractRequest } from '../_transport/request-contract';
import {
  findAnalysisItemOptionsWith,
  findAnalysisOrganizationOptionsWith,
  findAnalysisRegionOptionsWith,
  type AnalysisItemOptionsQueryInput,
  type AnalysisOrganizationOptionsQueryInput,
  type AnalysisRegionOptionsQueryInput
} from './find-analysis-options';
import {
  findAnalysisDistributionWith,
  type AnalysisDistributionQueryInput
} from './find-analysis-distribution';
import { findAnalysisMonthlyWith, type AnalysisMonthlyQueryInput } from './find-analysis-monthly';
import { findAnalysisHistoryWith, type AnalysisHistoryCondition } from './find-analysis-history';

export const analysisQueryKeys = {
  all: () => ['analysis'] as const,
  distribution: (query: AnalysisDistributionQueryInput | null) =>
    [...analysisQueryKeys.all(), 'distribution', query] as const,
  monthly: (query: AnalysisMonthlyQueryInput | null) =>
    [...analysisQueryKeys.all(), 'monthly', query] as const,
  regionOptions: (query: AnalysisRegionOptionsQueryInput | null) =>
    [...analysisQueryKeys.all(), 'region-options', query] as const,
  itemOptions: (query: AnalysisItemOptionsQueryInput | null) =>
    [...analysisQueryKeys.all(), 'item-options', query] as const,
  organizationOptions: (query: AnalysisOrganizationOptionsQueryInput | null) =>
    [...analysisQueryKeys.all(), 'organization-options', query] as const,
  history: (condition: AnalysisHistoryCondition, population: AnalysisHistoryPopulation) =>
    [...analysisQueryKeys.all(), 'history', condition, population] as const
};

export function createAnalysisQueries(request: ContractRequest) {
  return {
    all: analysisQueryKeys.all,
    /** 조건을 바꾸는 동안 앞 그림을 남긴다. 조건을 아직 만들 수 없으면(null) 읽지 않는다. */
    distribution(input: AnalysisDistributionQueryInput | null) {
      return queryOptions({
        queryKey: analysisQueryKeys.distribution(input),
        queryFn:
          input === null
            ? skipToken
            : ({ signal }) => findAnalysisDistributionWith(request, { ...input, signal }),
        placeholderData: keepPreviousData
      });
    },
    monthly(input: AnalysisMonthlyQueryInput | null) {
      return queryOptions({
        queryKey: analysisQueryKeys.monthly(input),
        queryFn:
          input === null
            ? skipToken
            : ({ signal }) => findAnalysisMonthlyWith(request, { ...input, signal }),
        placeholderData: keepPreviousData
      });
    },
    /*
     * 조건 막대의 판은 열려 있는 것만 묻는다(#1011). 판마다 조회가 따로라 지역 판을 열 때 품목 건수를 세지 않는다. 정규화한
     * query를 key에 담아 같은 조건을 다르게 적은 두 호출이 같은 항목을 보게 하고, 캐시 판정은 TanStack에 맡긴다.
     *
     * 조건이 무효하면(null) 조회를 만들지 않는다. 빈 키로 요청을 열면 그 실패가 화면의 정상 흐름이 된다.
     *
     * 조건을 바꾸면 건수가 다시 필요하지만, 그동안 목록을 비우면 펼쳐 놓은 여닫이가 한 번 비었다 다시 차면서 누르려던 줄이
     * 사라진다. 옛 건수를 잠깐 더 보여 주는 쪽이 목록이 통째로 깜빡이는 것보다 낫다 — 건수는 판단의 보조이고 고르는 일
     * 자체를 막으면 안 된다.
     */
    regionOptions(input: AnalysisRegionOptionsQueryInput | null) {
      return queryOptions({
        queryKey: analysisQueryKeys.regionOptions(input),
        queryFn:
          input === null
            ? skipToken
            : ({ signal }) => findAnalysisRegionOptionsWith(request, { ...input, signal }),
        placeholderData: keepPreviousData
      });
    },
    itemOptions(input: AnalysisItemOptionsQueryInput | null) {
      return queryOptions({
        queryKey: analysisQueryKeys.itemOptions(input),
        queryFn:
          input === null
            ? skipToken
            : ({ signal }) => findAnalysisItemOptionsWith(request, { ...input, signal }),
        placeholderData: keepPreviousData
      });
    },
    organizationOptions(input: AnalysisOrganizationOptionsQueryInput | null) {
      return queryOptions({
        queryKey: analysisQueryKeys.organizationOptions(input),
        queryFn:
          input === null
            ? skipToken
            : ({ signal }) => findAnalysisOrganizationOptionsWith(request, { ...input, signal }),
        placeholderData: keepPreviousData
      });
    },
    /**
     * 전체 이력은 스크롤하며 이어 읽는다. 다음 페이지는 **첫 페이지의 build**를 되돌려 보낸다 — 페이지마다
     * 그 순간의 활성 build를 읽으면 사이에 build가 바뀌어 같은 회차가 두 번 나오거나 빠진다. build가 바뀌면
     * 서버가 409로 거절하고, 화면은 처음부터 다시 읽는다.
     */
    history(condition: AnalysisHistoryCondition, population: AnalysisHistoryPopulation) {
      return infiniteQueryOptions({
        queryKey: analysisQueryKeys.history(condition, population),
        initialPageParam: null as {
          readonly cursor: string;
          readonly buildId: string | null;
        } | null,
        queryFn: ({ pageParam, signal }) =>
          findAnalysisHistoryWith(request, {
            condition,
            population,
            cursor: pageParam?.cursor ?? null,
            expectedBuildId: pageParam?.buildId ?? null,
            signal
          }),
        getNextPageParam: (last: AnalysisHistoryV1Response) =>
          last.nextCursor === null
            ? undefined
            : { cursor: last.nextCursor, buildId: last.meta.build.buildId }
      });
    }
  };
}
