/**
 * @module 책임: RSC가 세션 쿠키를 실어 학교 상세의 공개 칸(머리·요약, 자주 넣는 업체)을 읽는 표면과, dataplane push가 부르는
 * `org_round_summary` mart 캐시 무효화를 소유한다.
 */
import 'server-only';

import { privateServerRequest } from '../_transport/private-server-request.server';
import {
  getOrganizationProfileWith,
  type OrganizationProfileRead
} from './get-organization-profile';
import {
  listOrganizationBiddersWith,
  type OrganizationBiddersInput,
  type OrganizationBiddersRead
} from './list-organization-bidders';
import {
  listOrganizationRoundsWith,
  type OrganizationRoundsInput,
  type OrganizationRoundsRead
} from './list-organization-rounds';

export { revalidateOrgRoundSummaryCache } from './revalidate';
export { organizationQueryKeys } from './queries';
export type { OrganizationBiddersRead, OrganizationProfileRead, OrganizationRoundsRead };

/**
 * 학교 머리·요약이다. `ProviderSessionGuard` 뒤의 제품 데이터라 `use cache` 경계에서는 쿠키를 읽지 못해 401이 된다(ADR 0028 §4) —
 * 요청 쿠키를 그대로 실어 나른다. 없는 기관은 결과 값이고 그 밖의 실패는 던진다.
 */
export async function getOrganizationProfileFromServer(input: {
  readonly organizationId: string;
}): Promise<OrganizationProfileRead> {
  return await getOrganizationProfileWith(privateServerRequest, input);
}

/** 이 학교에 자주 넣는 업체다. 머리·요약과 같은 까닭으로 세션 쿠키를 실어 읽는다. */
export async function listOrganizationBiddersFromServer(
  input: Omit<OrganizationBiddersInput, 'signal'>
): Promise<OrganizationBiddersRead> {
  return await listOrganizationBiddersWith(privateServerRequest, input);
}

/** 이 학교의 지난 회차다. 공고 상세의 지난 낙찰 그림이 읽는다. */
export async function listOrganizationRoundsFromServer(
  input: Omit<OrganizationRoundsInput, 'signal'>
): Promise<OrganizationRoundsRead> {
  return await listOrganizationRoundsWith(privateServerRequest, input);
}
