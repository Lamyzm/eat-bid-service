/** @module 책임: RSC가 요청 쿠키로 운영자 고객 목록·고객 한 명·연락처 설정과 최근 본 업체를 읽는다. 운영자 데이터라 캐시하지 않는다. */
import 'server-only';

import { privateServerRequest } from '../_transport/private-server-request.server';
import { getOperatorContactSettingWith, type OperatorContactSettingRead } from './contact-setting';
import {
  getOperatorCustomerWith,
  listOperatorCustomersWith,
  type OperatorCustomerListInput,
  type OperatorCustomerListRead,
  type OperatorCustomerRead
} from './customers';
import { listOperatorRecentFirmsWith, type OperatorRecentFirmsRead } from './firms';

export type {
  OperatorContactSettingRead,
  OperatorCustomerListRead,
  OperatorCustomerRead,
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
