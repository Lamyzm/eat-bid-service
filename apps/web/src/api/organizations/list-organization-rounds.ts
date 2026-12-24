/** @module 책임: 학교 하나의 지난 공고 결과(`listOrganizationRounds`)를 계약 경로로 읽고, 없는 기관을 결과 값으로 돌려준다(#1249). */
import {
  organizationDetailV1Operations,
  type OrganizationRoundsV1Response
} from '@eatbid/contracts/api/v1/organizations';

import type { ContractRequest } from '../_transport/request-contract';

export type OrganizationRoundsRead =
  | { readonly kind: 'rounds'; readonly response: OrganizationRoundsV1Response }
  | { readonly kind: 'not-found' };

export interface OrganizationRoundsInput {
  readonly organizationId: string;
  readonly period: '12m' | '24m';
  /** 하한율 하나로 좁힌다. 하한율이 다르면 하한이 다른 자리에 서서 견줄 수 없다. */
  readonly floorRate?: string;
}

export async function listOrganizationRoundsWith(
  request: ContractRequest,
  input: OrganizationRoundsInput & { readonly signal?: AbortSignal }
): Promise<OrganizationRoundsRead> {
  const operation = organizationDetailV1Operations.listOrganizationRounds;
  const query = operation.querySchema.parse({ period: input.period, floorRate: input.floorRate });
  try {
    const response = await request({
      operation,
      path: { organizationId: input.organizationId },
      query,
      signal: input.signal
    });
    return { kind: 'rounds', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}
