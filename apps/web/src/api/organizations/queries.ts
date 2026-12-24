/** @module 책임: 학교 하나의 회차·업체 목록 조회의 query key 계층과 AbortSignal 전달 queryOptions를 소유한다. 모두 로그인한 계정이면 같은 답을 받는 공개 사실이다. */
import { keepPreviousData, queryOptions } from '@tanstack/react-query';

import type { ContractRequest } from '../_transport/request-contract';
import {
  listOrganizationBiddersWith,
  type OrganizationBiddersInput
} from './list-organization-bidders';
import {
  listOrganizationRoundsWith,
  type OrganizationRoundsInput
} from './list-organization-rounds';

type RoundsQuery = OrganizationRoundsInput['query'];
type BiddersQuery = OrganizationBiddersInput['query'];

export const organizationQueryKeys = {
  all: () => ['organizations'] as const,
  rounds: (organizationId: string, query: RoundsQuery) =>
    [...organizationQueryKeys.all(), organizationId, 'rounds', query ?? null] as const,
  bidders: (organizationId: string, query: BiddersQuery) =>
    [...organizationQueryKeys.all(), organizationId, 'bidders', query ?? null] as const
};

export function createOrganizationQueries(request: ContractRequest) {
  return {
    /** 품목·건수를 바꾸는 동안 앞 그림을 그대로 둔다 — 비었다 차면 읽던 자리가 사라진다. */
    rounds(organizationId: string, query?: RoundsQuery) {
      return queryOptions({
        queryKey: organizationQueryKeys.rounds(organizationId, query),
        queryFn: ({ signal }) =>
          listOrganizationRoundsWith(request, { organizationId, query, signal }),
        placeholderData: keepPreviousData
      });
    },
    bidders(organizationId: string, query?: BiddersQuery) {
      return queryOptions({
        queryKey: organizationQueryKeys.bidders(organizationId, query),
        queryFn: ({ signal }) =>
          listOrganizationBiddersWith(request, { organizationId, query, signal }),
        placeholderData: keepPreviousData
      });
    }
  };
}
