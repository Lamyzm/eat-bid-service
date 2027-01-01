/** @module 책임: RSC가 업체 한 곳 화면을 그릴 때 읽는 통화 재료의 서버 전용 표면을 제공한다(ADR 0158). */
import 'server-only';

import { privateServerRequest } from '../_transport/private-server-request.server';
import { getOperatorCallSheetWith, type OperatorCallSheetRead } from './calls';

export type { OperatorCallSheetRead };

/** 지난달까지 12달의 합계, 번호 출처, 맡은 사람, 전화할 곳에서의 차례다. */
export async function getOperatorCallSheetFromServer(
  supplierPartyId: string
): Promise<OperatorCallSheetRead> {
  return await getOperatorCallSheetWith(privateServerRequest, { supplierPartyId });
}
