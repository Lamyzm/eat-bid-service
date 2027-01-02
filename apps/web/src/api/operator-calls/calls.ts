/**
 * @module 책임: 운영자가 통화하려고 담은 업체 목록과 업체 한 곳의 통화 재료를 읽고, 담기·빼기·차례 바꾸기·맡기와 통화의 시작·나가기·결과 남기기를
 * 계약으로 검증하고 transport 독립으로 수행한다(ADR 0158).
 */
import {
  operatorFirmCallV1Operations,
  type OperatorCallListAddOutcome,
  type OperatorCallListOrderOutcome,
  type OperatorCallListRemoveOutcome,
  type OperatorCallListV1Response,
  type OperatorCallRecordOutcome,
  type OperatorCallSheetV1Response,
  type OperatorCallStartOutcome,
  type OperatorFirmHoldOutcome,
  type RecordOperatorCallResultCommand
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorFirmCallV1Operations;

/** 운영자가 아니면 서버가 403을 낸다. 장애가 아니라 "볼 수 없음"으로 그리게 값으로 돌려준다. */
export type OperatorCallListRead =
  | { readonly kind: 'list'; readonly response: OperatorCallListV1Response }
  | { readonly kind: 'forbidden' };

/** 404는 주소의 업체 번호가 eaT 업체에 없는 경우다. */
export type OperatorCallSheetRead =
  | { readonly kind: 'sheet'; readonly response: OperatorCallSheetV1Response }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'not-found' };

export async function getOperatorCallListWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal }
): Promise<OperatorCallListRead> {
  try {
    const response = await request({
      operation: operations.getOperatorCallList,
      path: undefined,
      // 연락한 날은 물은 요청에만 실린다. 배포가 겹치는 동안의 옛 서버는 이 경로의 query를 읽지 않아 400 없이 그 날짜만 빠진다.
      query: { include: 'last-contacted-on' },
      signal: input.signal
    });
    return { kind: 'list', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

export async function getOperatorCallSheetWith(
  request: ContractRequest,
  input: { readonly supplierPartyId: string; readonly signal?: AbortSignal }
): Promise<OperatorCallSheetRead> {
  try {
    const response = await request({
      operation: operations.getOperatorCallSheet,
      path: { supplierPartyId: input.supplierPartyId },
      // 업체 목록과 같다. 옛 서버는 추천이 나오는 공고의 수만 빠진 통화 재료를 준다.
      query: { include: 'recommendable-bids' },
      signal: input.signal
    });
    return { kind: 'sheet', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

/** `seatConfirmed`는 같은 지역과 품목에 고객이 있는 것을 보고도 담는다는 뜻이다. 먼저 false로 보내 고객이 있는지 묻는다. */
export function addOperatorCallListFirmWith(
  request: ContractRequest,
  input: { readonly supplierPartyId: string; readonly seatConfirmed: boolean }
): Promise<OperatorCallListAddOutcome> {
  return request({
    operation: operations.addOperatorCallListFirm,
    path: { supplierPartyId: input.supplierPartyId },
    body: { seatConfirmed: input.seatConfirmed }
  });
}

export function removeOperatorCallListFirmWith(
  request: ContractRequest,
  input: { readonly supplierPartyId: string }
): Promise<OperatorCallListRemoveOutcome> {
  return request({
    operation: operations.removeOperatorCallListFirm,
    path: { supplierPartyId: input.supplierPartyId }
  });
}

/** 담은 업체 전체를 새 차례로 보낸다. 그사이 목록이 바뀌었으면 서버가 저장하지 않고 `list-changed`로 답한다. */
export function setOperatorCallListOrderWith(
  request: ContractRequest,
  input: { readonly supplierPartyIds: readonly string[] }
): Promise<OperatorCallListOrderOutcome> {
  return request({
    operation: operations.setOperatorCallListOrder,
    path: undefined,
    body: { supplierPartyIds: [...input.supplierPartyIds] }
  });
}

export function holdOperatorFirmWith(
  request: ContractRequest,
  input: { readonly supplierPartyId: string }
): Promise<OperatorFirmHoldOutcome> {
  return request({
    operation: operations.holdOperatorFirm,
    path: { supplierPartyId: input.supplierPartyId }
  });
}

/** `seatConfirmed`는 담기와 같은 뜻이다. 이미 담은 업체면 서버가 고객을 다시 묻지 않는다. */
export function startOperatorCallWith(
  request: ContractRequest,
  input: { readonly supplierPartyId: string; readonly seatConfirmed: boolean }
): Promise<OperatorCallStartOutcome> {
  return request({
    operation: operations.startOperatorCall,
    path: { supplierPartyId: input.supplierPartyId },
    body: { seatConfirmed: input.seatConfirmed }
  });
}

/** 결과를 남기지 않고 통화에서 나간다. 이미 끝난 통화여도 성공한다. */
export async function leaveOperatorCallWith(
  request: ContractRequest,
  input: { readonly callId: string }
): Promise<void> {
  await request({ operation: operations.leaveOperatorCall, path: { callId: input.callId } });
}

export function recordOperatorCallResultWith(
  request: ContractRequest,
  input: { readonly callId: string; readonly command: RecordOperatorCallResultCommand }
): Promise<OperatorCallRecordOutcome> {
  return request({
    operation: operations.recordOperatorCallResult,
    path: { callId: input.callId },
    body: input.command
  });
}
