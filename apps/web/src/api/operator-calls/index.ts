/** @module 책임: browser consumer가 쓰는 통화 목록 조회와 명령(담기, 빼기, 차례 바꾸기, 맡기)의 공개 표면을 제공한다(ADR 0158). */
import type {
  OperatorCallListAddOutcome,
  OperatorCallListOrderOutcome,
  OperatorCallListRemoveOutcome,
  OperatorFirmHoldOutcome
} from '@eatbid/contracts/api/v1/operator';

import { browserRequest } from '../_transport/browser-request';
import {
  addOperatorCallListFirmWith,
  getOperatorCallListWith,
  holdOperatorFirmWith,
  removeOperatorCallListFirmWith,
  setOperatorCallListOrderWith,
  type OperatorCallListRead
} from './calls';
import { createOperatorCallQueries } from './queries';

export type {
  OperatorCallFirm,
  OperatorCallListAddOutcome,
  OperatorCallListV1Response,
  OperatorCallResult,
  OperatorCallSheetV1Response,
  OperatorContactedFirm
} from '@eatbid/contracts/api/v1/operator';
export { maxOperatorCallListFirms } from '@eatbid/contracts/api/v1/operator';
export type { OperatorCallListRead, OperatorCallSheetRead } from './calls';
export { operatorCallQueryKeys } from './queries';

export const operatorCallQueries = createOperatorCallQueries(browserRequest);

/** 보이는 목록을 바꾸지 않고 지금 목록만 읽는다. 화면에 세울 때는 `operatorCallQueries.list()`를 쓴다. */
export function readOperatorCallList(): Promise<OperatorCallListRead> {
  return getOperatorCallListWith(browserRequest, {});
}

/** 업체를 전화할 곳에 담는다. `seatConfirmed`는 같은 지역과 품목의 고객을 보고도 담는다는 뜻이다. */
export function addOperatorCallListFirm(
  supplierPartyId: string,
  seatConfirmed: boolean
): Promise<OperatorCallListAddOutcome> {
  return addOperatorCallListFirmWith(browserRequest, { supplierPartyId, seatConfirmed });
}

export function removeOperatorCallListFirm(
  supplierPartyId: string
): Promise<OperatorCallListRemoveOutcome> {
  return removeOperatorCallListFirmWith(browserRequest, { supplierPartyId });
}

export function setOperatorCallListOrder(
  supplierPartyIds: readonly string[]
): Promise<OperatorCallListOrderOutcome> {
  return setOperatorCallListOrderWith(browserRequest, { supplierPartyIds });
}

/** 업체를 내가 맡는다. 다른 운영자가 맡은 업체면 넘겨받는다. */
export function holdOperatorFirm(supplierPartyId: string): Promise<OperatorFirmHoldOutcome> {
  return holdOperatorFirmWith(browserRequest, { supplierPartyId });
}
