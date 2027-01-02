/**
 * @module 책임: browser consumer가 쓰는 통화 목록 조회, 목록의 명령(담기, 빼기, 차례 바꾸기, 맡기), 통화 한 번의 명령(시작, 나가기, 결과 남기기)과 통화하면서
 * 보는 글의 공개 표면을 제공한다(ADR 0158).
 */
import type {
  OperatorCallListAddOutcome,
  OperatorCallListOrderOutcome,
  OperatorCallListRemoveOutcome,
  OperatorCallRecordOutcome,
  OperatorCallScriptSaveOutcome,
  OperatorCallStartOutcome,
  OperatorFirmHoldOutcome,
  RecordOperatorCallResultCommand,
  SetOperatorCallScriptCommand
} from '@eatbid/contracts/api/v1/operator';

import { browserRequest } from '../_transport/browser-request';
import {
  addOperatorCallListFirmWith,
  getOperatorCallListWith,
  holdOperatorFirmWith,
  leaveOperatorCallWith,
  recordOperatorCallResultWith,
  removeOperatorCallListFirmWith,
  setOperatorCallListOrderWith,
  startOperatorCallWith,
  type OperatorCallListRead
} from './calls';
import { createOperatorCallQueries } from './queries';
import { setOperatorCallScriptWith } from './script';

export type {
  OperatorCallDifficulty,
  OperatorCallFirm,
  OperatorCallListAddOutcome,
  OperatorCallListV1Response,
  OperatorCallRecordOutcome,
  OperatorCallResult,
  OperatorCallScript,
  OperatorCallScriptRevision,
  OperatorCallScriptSaveOutcome,
  OperatorCallSheetV1Response,
  OperatorCallStartOutcome,
  OperatorContactedFirm,
  RecordOperatorCallResultCommand,
  SetOperatorCallScriptCommand
} from '@eatbid/contracts/api/v1/operator';
export {
  maxOperatorCallListFirms,
  operatorCallScriptLimits
} from '@eatbid/contracts/api/v1/operator';
export type { OperatorCallListRead, OperatorCallSheetRead } from './calls';
export type { OperatorCallScriptRead } from './script';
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

/** 통화를 시작한다. 담겨 있지 않은 업체면 목록에 담고 내가 맡는다. 내가 앞서 끝내지 않은 통화는 결과 없이 닫힌다. */
export function startOperatorCall(
  supplierPartyId: string,
  seatConfirmed: boolean
): Promise<OperatorCallStartOutcome> {
  return startOperatorCallWith(browserRequest, { supplierPartyId, seatConfirmed });
}

export function leaveOperatorCall(callId: string): Promise<void> {
  return leaveOperatorCallWith(browserRequest, { callId });
}

export function recordOperatorCallResult(
  callId: string,
  command: RecordOperatorCallResultCommand
): Promise<OperatorCallRecordOutcome> {
  return recordOperatorCallResultWith(browserRequest, { callId, command });
}

export function setOperatorCallScript(
  command: SetOperatorCallScriptCommand
): Promise<OperatorCallScriptSaveOutcome> {
  return setOperatorCallScriptWith(browserRequest, command);
}
