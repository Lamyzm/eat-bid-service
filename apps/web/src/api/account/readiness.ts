/** @module 책임: 내 계정 준비 순서가 읽는 내 준비 상태(사업장별 첫 eaT 관측·이용권 기간)를 계약대로 조회하는 transport 독립 함수를 소유한다(ADR 0096 결정 1, #1065). */
import { myReadinessV1Operations, type MyReadinessV1Response } from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';
import { mapAccountResourceError } from './account-resource-error';

export async function getMyReadinessWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal } = {}
): Promise<MyReadinessV1Response> {
  try {
    return await request({
      operation: myReadinessV1Operations.getMyReadiness,
      path: undefined,
      signal: input.signal
    });
  } catch (error) {
    throw mapAccountResourceError(request, error);
  }
}
