/**
 * @module 책임: 학교 하나의 처음 회차부터의 낙찰값과 하한(`listOrganizationRoundHistory`)을 계약 경로로 읽고, 없는 기관을 결과 값으로 돌려준다.
 */
import {
  organizationDetailV1Operations,
  type OrganizationRoundHistoryV1Response
} from '@eatbid/contracts/api/v1/organizations';
import type { OperationQueryInput } from '@eatbid/contracts/api/v1/auctions';

import type { ContractRequest } from '../_transport/request-contract';

export type OrganizationRoundHistoryRead =
  | { readonly kind: 'history'; readonly response: OrganizationRoundHistoryV1Response }
  | { readonly kind: 'not-found' };

type HistoryQuery = OperationQueryInput<
  typeof organizationDetailV1Operations.listOrganizationRoundHistory
>;

export interface OrganizationRoundHistoryInput {
  readonly organizationId: string;
  readonly query?: HistoryQuery;
  readonly signal?: AbortSignal;
}

export async function listOrganizationRoundHistoryWith(
  request: ContractRequest,
  input: OrganizationRoundHistoryInput
): Promise<OrganizationRoundHistoryRead> {
  const operation = organizationDetailV1Operations.listOrganizationRoundHistory;
  try {
    const response = await request({
      operation,
      path: { organizationId: input.organizationId },
      query: operation.querySchema.parse(input.query ?? {}),
      signal: input.signal
    });
    return { kind: 'history', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}
