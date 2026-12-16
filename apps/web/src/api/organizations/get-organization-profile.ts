/**
 * @module 책임: 학교(구매기관) 하나의 머리·요약(`getOrganizationProfile`)을 계약 경로로 읽고, 없는 기관을 예외가 아닌 결과 값으로 돌려준다.
 */
import {
  organizationDetailV1Operations,
  type OrganizationProfileV1Response
} from '@eatbid/contracts/api/v1/organizations';

import type { ContractRequest } from '../_transport/request-contract';

export type OrganizationProfileRead =
  | { readonly kind: 'profile'; readonly response: OrganizationProfileV1Response }
  | { readonly kind: 'not-found' };

export async function getOrganizationProfileWith(
  request: ContractRequest,
  input: { readonly organizationId: string; readonly signal?: AbortSignal }
): Promise<OrganizationProfileRead> {
  try {
    const response = await request({
      operation: organizationDetailV1Operations.getOrganizationProfile,
      path: { organizationId: input.organizationId },
      signal: input.signal
    });
    return { kind: 'profile', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}
