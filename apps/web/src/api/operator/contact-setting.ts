/** @module 책임: 운영자 연락처·입금 계좌 설정의 조회·교체를 operation 계약으로 검증하고 transport 독립으로 수행한다(#401). */
import {
  operatorContactSettingV1Operations,
  type OperatorContactSettingV1Response,
  type PutOperatorContactSettingCommand
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorContactSettingV1Operations;

/** 운영자 권한이 없으면 서버가 403을 낸다. 화면은 그것을 장애가 아니라 "볼 수 없음"으로 그린다. */
export type OperatorContactSettingRead =
  | { readonly kind: 'setting'; readonly setting: OperatorContactSettingV1Response }
  | { readonly kind: 'forbidden' };

export async function getOperatorContactSettingWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal } = {}
): Promise<OperatorContactSettingRead> {
  try {
    const setting = await request({
      operation: operations.getOperatorContactSetting,
      path: undefined,
      signal: input.signal
    });
    return { kind: 'setting', setting };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

export async function putOperatorContactSettingWith(
  request: ContractRequest,
  input: PutOperatorContactSettingCommand
): Promise<OperatorContactSettingV1Response> {
  return await request({
    operation: operations.putOperatorContactSetting,
    path: undefined,
    body: operations.putOperatorContactSetting.bodySchema.parse(input)
  });
}
