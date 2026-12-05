/** @module 책임: 운영자 업체 검색·최근 본 업체 목록·고른 업체 남기기 operation을 계약으로 검증하고 transport 독립으로 수행한다(#251). */
import {
  operatorFirmV1Operations,
  type OperatorFirmSearchV1Response,
  type OperatorRecentFirmsV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorFirmV1Operations;

/** 운영자가 아니면 서버가 403을 낸다. 화면은 그것을 장애가 아니라 "막대가 없음"으로 그린다. */
export type OperatorRecentFirmsRead =
  | { readonly kind: 'firms'; readonly response: OperatorRecentFirmsV1Response }
  | { readonly kind: 'forbidden' };

export async function searchOperatorFirmsWith(
  request: ContractRequest,
  input: { readonly q: string; readonly signal?: AbortSignal }
): Promise<OperatorFirmSearchV1Response> {
  const operation = operations.searchOperatorFirms;
  return await request({
    operation,
    path: undefined,
    query: operation.querySchema.parse({ q: input.q }),
    signal: input.signal
  });
}

export async function listOperatorRecentFirmsWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal } = {}
): Promise<OperatorRecentFirmsRead> {
  try {
    return {
      kind: 'firms',
      response: await request({
        operation: operations.listOperatorRecentFirms,
        path: undefined,
        signal: input.signal
      })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

export async function recordOperatorRecentFirmWith(
  request: ContractRequest,
  input: { readonly supplierPartyId: string }
): Promise<OperatorRecentFirmsV1Response> {
  return await request({
    operation: operations.recordOperatorRecentFirm,
    path: { supplierPartyId: input.supplierPartyId }
  });
}
