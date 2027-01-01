/**
 * @module 책임: 학교 하나의 처음 회차부터 내 사업장마다 넣은 값(`listMyOrganizationBids`)을 읽고, 그 query key를 계정 개인 하위 트리 아래에서 소유한다.
 */
import { queryOptions } from '@tanstack/react-query';
import {
  myOrganizationV1Operations,
  type MyOrganizationBidsV1Response
} from '@eatbid/contracts/api/v1/organizations';

import type { ContractRequest } from '../_transport/request-contract';
import { accountQueryKeys, type PrivateWorkspaceScope } from './queries';

export type { MyOrganizationBidsV1Response };

/** 개인 하위 트리 아래다 — 계정 전환·로그아웃의 폐기가 그대로 적용된다(ADR 0032 §9). */
export const myOrganizationQueryKeys = {
  bids: (scope: PrivateWorkspaceScope, organizationId: string) =>
    [
      ...accountQueryKeys.workspace(scope.principalId, scope.workspaceId),
      'organization-bids',
      organizationId
    ] as const
};

export function createMyOrganizationQueries(request: ContractRequest) {
  return {
    bids(scope: PrivateWorkspaceScope, organizationId: string) {
      return queryOptions({
        queryKey: myOrganizationQueryKeys.bids(scope, organizationId),
        queryFn: ({ signal }) =>
          request({
            operation: myOrganizationV1Operations.listMyOrganizationBids,
            path: { organizationId },
            signal
          })
      });
    }
  };
}
