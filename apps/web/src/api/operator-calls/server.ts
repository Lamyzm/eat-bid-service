/** @module 책임: RSC가 업체 한 곳, 통화, 통화 대본 화면을 그릴 때 읽는 통화 재료와 대본의 서버 전용 표면을 제공한다(ADR 0158). */
import 'server-only';

import { privateServerRequest } from '../_transport/private-server-request.server';
import { getOperatorCallSheetWith, type OperatorCallSheetRead } from './calls';
import { getOperatorCallScriptWith, type OperatorCallScriptRead } from './script';

export type { OperatorCallSheetRead };

/** 지난달까지 12달의 합계, 번호 출처, 맡은 사람, 전화할 곳에서의 차례다. */
export async function getOperatorCallSheetFromServer(
  supplierPartyId: string
): Promise<OperatorCallSheetRead> {
  return await getOperatorCallSheetWith(privateServerRequest, { supplierPartyId });
}

/** 통화하면서 보는 글의 지금 판이다. 아직 쓰지 않았으면 비어 있다고 답한다. */
export async function getOperatorCallScriptFromServer(): Promise<OperatorCallScriptRead> {
  return await getOperatorCallScriptWith(privateServerRequest, {});
}
