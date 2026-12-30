/** @module 책임: 운영자가 보는 고객 계정의 사업장 칸 수 읽기·바꾸기 operation을 계약으로 검증하고 transport 독립으로 수행한다(#1445). */
import {
  operatorBusinessSlotsV1Operations,
  type OperatorBusinessSlotsV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorBusinessSlotsV1Operations;

export async function getOperatorBusinessSlotsWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly signal?: AbortSignal }
): Promise<OperatorBusinessSlotsV1Response> {
  return await request({
    operation: operations.getOperatorBusinessSlots,
    path: { workspaceId: input.workspaceId },
    signal: input.signal
  });
}

/** 칸 수를 바꾼다. 등록한 사업장보다 작아도 되고, 넘은 사업장은 그대로 값을 받는다. 바꾼 뒤의 칸 수와 기록을 돌려받는다. */
export async function setOperatorBusinessSlotsWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly slots: number }
): Promise<OperatorBusinessSlotsV1Response> {
  return await request({
    operation: operations.setOperatorBusinessSlots,
    path: { workspaceId: input.workspaceId },
    body: operations.setOperatorBusinessSlots.bodySchema.parse({ slots: input.slots })
  });
}
