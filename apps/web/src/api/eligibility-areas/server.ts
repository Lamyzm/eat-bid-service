/** @module 책임: RSC가 참가제한지역 선택 목록을 읽고, 실패를 화면이 고르개만 접을 수 있는 결과 값으로 돌려준다. */
import 'server-only';

import type { ListEligibilityAreasV1Response } from '@eatbid/contracts/api/v1/eligibility-areas';

import { privateServerRequest } from '../_transport/private-server-request.server';
import { listEligibilityAreasWith } from './list-eligibility-areas';

/** 목록을 못 읽은 일이 분석 화면 전체를 지우면 안 된다. 고르개만 빠지도록 값으로 돌려준다. */
export type EligibilityAreasRead =
  | { readonly kind: 'areas'; readonly response: ListEligibilityAreasV1Response }
  | { readonly kind: 'read-failed' };

export async function listEligibilityAreasFromServer(): Promise<EligibilityAreasRead> {
  try {
    return { kind: 'areas', response: await listEligibilityAreasWith(privateServerRequest) };
  } catch (error) {
    if (privateServerRequest.isUpstreamUnavailable(error)) return { kind: 'read-failed' };
    throw error;
  }
}
