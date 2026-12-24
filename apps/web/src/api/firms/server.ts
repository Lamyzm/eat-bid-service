/**
 * @module 책임: RSC가 세션 쿠키를 실어 업체 찾기·업체 상세(머리·요약, 넣은 공고)를 읽는 표면을 소유한다(#1005).
 */
import 'server-only';

import type {
  FirmBidsQuery,
  FirmProfileQuery,
  FirmSearchQuery
} from '@eatbid/contracts/api/v1/firms';

import { privateServerRequest } from '../_transport/private-server-request.server';
import { getFirmProfileWith, type FirmProfileRead } from './get-firm-profile';
import { listFirmBidsWith, type FirmBidsRead } from './list-firm-bids';
import { searchFirmsWith, type FirmSearchRead } from './search-firms';

export type { FirmBidsRead, FirmProfileRead, FirmSearchRead };

/**
 * 셋 다 계정·이용권을 묻는 다른 업체의 이력이라 `use cache`에 두지 않는다 — 캐시 경계에서는 쿠키를 읽지 못하고, 계정마다 이용권과 검색 횟수가
 * 다르다(ADR 0028 §4). 요청 쿠키를 그대로 실어 나른다.
 */
export async function searchFirmsFromServer(input: {
  readonly q: string;
  readonly cursor?: string;
  readonly include?: FirmSearchQuery['include'];
}): Promise<FirmSearchRead> {
  return await searchFirmsWith(privateServerRequest, input);
}

export async function getFirmProfileFromServer(input: {
  readonly supplierPartyId: string;
  readonly query: FirmProfileQuery;
}): Promise<FirmProfileRead> {
  return await getFirmProfileWith(privateServerRequest, input);
}

export async function listFirmBidsFromServer(input: {
  readonly supplierPartyId: string;
  readonly query: Partial<FirmBidsQuery>;
}): Promise<FirmBidsRead> {
  return await listFirmBidsWith(privateServerRequest, input);
}
