/** @module 책임: RSC가 요청 쿠키로 운영자 고객 목록·고객 한 명·연락처 설정·업체 선택지·최근 본 업체·업체 장부를 읽는다. 운영자 데이터라 캐시하지 않는다. */
import 'server-only';

import type {
  OperatorFirmCandidate,
  OperatorFirmSearchV1Response
} from '@eatbid/contracts/api/v1/operator';

import { privateServerRequest } from '../_transport/private-server-request.server';
import { privateServerHeavyRequest } from '../_transport/private-server-request.server';
import { getOperatorContactSettingWith, type OperatorContactSettingRead } from './contact-setting';
import {
  getOperatorCustomerWith,
  listOperatorCustomersWith,
  type OperatorCustomerListInput,
  type OperatorCustomerListRead,
  type OperatorCustomerRead
} from './customers';
import {
  getOperatorFirmLedgerWith,
  type OperatorFirmLedgerInput,
  type OperatorFirmLedgerRead
} from './firm-ledger';
import {
  listOperatorRecentFirmsWith,
  searchOperatorFirmsWith,
  type OperatorRecentFirmsRead
} from './firms';

export type {
  OperatorContactSettingRead,
  OperatorCustomerListRead,
  OperatorCustomerRead,
  OperatorFirmCandidate,
  OperatorFirmSearchV1Response,
  OperatorFirmLedgerRead,
  OperatorRecentFirmsRead
};

export async function listOperatorRecentFirmsFromServer(): Promise<OperatorRecentFirmsRead> {
  return await listOperatorRecentFirmsWith(privateServerRequest);
}

export async function listOperatorCustomersFromServer(
  input: OperatorCustomerListInput
): Promise<OperatorCustomerListRead> {
  return await listOperatorCustomersWith(privateServerRequest, input);
}

export async function getOperatorCustomerFromServer(
  workspaceId: string
): Promise<OperatorCustomerRead> {
  return await getOperatorCustomerWith(privateServerRequest, { workspaceId });
}

export async function getOperatorContactSettingFromServer(): Promise<OperatorContactSettingRead> {
  return await getOperatorContactSettingWith(privateServerRequest);
}

/** 업체 하나의 12달 장부다. 사장님 장부와 같은 무거운 조회 예산을 쓴다. */
export async function getOperatorFirmLedgerFromServer(
  input: Omit<OperatorFirmLedgerInput, 'signal'>
): Promise<OperatorFirmLedgerRead> {
  return await getOperatorFirmLedgerWith(privateServerHeavyRequest, input);
}

/** 성적 화면이 같은 사업자번호로 투찰한 업체를 모두 찾을 때 쓴다(#403). 검색 칸과 같은 operation이다. */
export async function searchOperatorFirmsFromServer(
  q: string
): Promise<OperatorFirmSearchV1Response> {
  return await searchOperatorFirmsWith(privateServerRequest, { q });
}
