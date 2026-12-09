/** @module 책임: RSC가 요청 쿠키로 운영자 시장 자리 목록·업체 선택지와 최근 본 업체를 읽는다. 운영자 데이터라 캐시하지 않는다. */
import 'server-only';

import { privateServerRequest } from '../_transport/private-server-request.server';
import { getOperatorContactSettingWith, type OperatorContactSettingRead } from './contact-setting';
import { listOperatorRecentFirmsWith, type OperatorRecentFirmsRead } from './firms';
import { listOperatorMarketSeatsWith, type OperatorMarketSeatsRead } from './market-seats';

export type { OperatorContactSettingRead, OperatorMarketSeatsRead, OperatorRecentFirmsRead };

export async function listOperatorMarketSeatsFromServer(): Promise<OperatorMarketSeatsRead> {
  return await listOperatorMarketSeatsWith(privateServerRequest);
}

export async function listOperatorRecentFirmsFromServer(): Promise<OperatorRecentFirmsRead> {
  return await listOperatorRecentFirmsWith(privateServerRequest);
}

export async function getOperatorContactSettingFromServer(): Promise<OperatorContactSettingRead> {
  return await getOperatorContactSettingWith(privateServerRequest);
}
