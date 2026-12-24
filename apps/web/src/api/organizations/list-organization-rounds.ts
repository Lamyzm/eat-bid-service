/**
 * @module 책임: 학교 하나의 지난 개찰 회차(`listOrganizationRounds`)를 계약 경로로 읽고, 없는 기관을 결과 값으로 돌려준다.
 */
import {
  organizationDetailV1Operations,
  type OrganizationRoundsV1Response
} from '@eatbid/contracts/api/v1/organizations';
import type { OperationQueryInput } from '@eatbid/contracts/api/v1/auctions';

import type { ContractRequest } from '../_transport/request-contract';

export type OrganizationRoundsRead =
  | { readonly kind: 'rounds'; readonly response: OrganizationRoundsV1Response }
  | { readonly kind: 'not-found' };

type RoundsQuery = OperationQueryInput<
  typeof organizationDetailV1Operations.listOrganizationRounds
>;

export interface OrganizationRoundsInput {
  readonly organizationId: string;
  readonly query?: RoundsQuery;
  readonly signal?: AbortSignal;
}

export async function listOrganizationRoundsWith(
  request: ContractRequest,
  input: OrganizationRoundsInput
): Promise<OrganizationRoundsRead> {
  const operation = organizationDetailV1Operations.listOrganizationRounds;
  try {
    const response = await request({
      operation,
      path: { organizationId: input.organizationId },
      query: operation.querySchema.parse(input.query ?? {}),
      signal: input.signal
    });
    return { kind: 'rounds', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}
