/**
 * @module 책임: 학교 하나에 명단을 낸 업체 목록(`listOrganizationBidders`)을 기간·품목 조건과 함께 계약 경로로 읽고, 없는 기관을 결과 값으로 돌려준다.
 */
import {
  organizationDetailV1Operations,
  type OrganizationBiddersV1Response
} from '@eatbid/contracts/api/v1/organizations';
import type { OperationQueryInput } from '@eatbid/contracts/api/v1/auctions';

import type { ContractRequest } from '../_transport/request-contract';

export type OrganizationBiddersRead =
  | { readonly kind: 'bidders'; readonly response: OrganizationBiddersV1Response }
  | { readonly kind: 'not-found' };

type BiddersQuery = OperationQueryInput<
  typeof organizationDetailV1Operations.listOrganizationBidders
>;

export interface OrganizationBiddersInput {
  readonly organizationId: string;
  /** 없으면 지난 12달 전체 품목이다(서버 기본). */
  readonly query?: BiddersQuery;
  readonly signal?: AbortSignal;
}

export async function listOrganizationBiddersWith(
  request: ContractRequest,
  input: OrganizationBiddersInput
): Promise<OrganizationBiddersRead> {
  const operation = organizationDetailV1Operations.listOrganizationBidders;
  try {
    const response = await request({
      operation,
      path: { organizationId: input.organizationId },
      ...(input.query === undefined ? {} : { query: operation.querySchema.parse(input.query) }),
      signal: input.signal
    });
    return { kind: 'bidders', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}
