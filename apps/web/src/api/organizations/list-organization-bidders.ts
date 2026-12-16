/**
 * @module 책임: 학교 하나에 지난 12달 명단을 낸 업체 목록(`listOrganizationBidders`)을 계약 경로로 읽고, 없는 기관을 결과 값으로 돌려준다.
 */
import {
  organizationDetailV1Operations,
  type OrganizationBiddersV1Response
} from '@eatbid/contracts/api/v1/organizations';

import type { ContractRequest } from '../_transport/request-contract';

export type OrganizationBiddersRead =
  | { readonly kind: 'bidders'; readonly response: OrganizationBiddersV1Response }
  | { readonly kind: 'not-found' };

export async function listOrganizationBiddersWith(
  request: ContractRequest,
  input: { readonly organizationId: string; readonly signal?: AbortSignal }
): Promise<OrganizationBiddersRead> {
  try {
    const response = await request({
      operation: organizationDetailV1Operations.listOrganizationBidders,
      path: { organizationId: input.organizationId },
      signal: input.signal
    });
    return { kind: 'bidders', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}
