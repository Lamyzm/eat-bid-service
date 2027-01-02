/** @module 책임: 운영자가 통화하면서 보는 글을 읽고 저장하는 요청을 계약으로 검증하고 transport 독립으로 수행한다(ADR 0158). */
import {
  operatorCallScriptV1Operations,
  type OperatorCallScriptRevision,
  type OperatorCallScriptSaveOutcome,
  type SetOperatorCallScriptCommand
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorCallScriptV1Operations;

/** 아직 쓰지 않은 글은 실패가 아니다. 화면이 쓰는 자리를 보이게 `current`가 null인 답으로 돌려준다. */
export type OperatorCallScriptRead =
  | { readonly kind: 'script'; readonly current: OperatorCallScriptRevision | null }
  | { readonly kind: 'forbidden' };

export async function getOperatorCallScriptWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal }
): Promise<OperatorCallScriptRead> {
  try {
    const { current } = await request({
      operation: operations.getOperatorCallScript,
      path: undefined,
      signal: input.signal
    });
    return { kind: 'script', current };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

export function setOperatorCallScriptWith(
  request: ContractRequest,
  command: SetOperatorCallScriptCommand
): Promise<OperatorCallScriptSaveOutcome> {
  return request({
    operation: operations.setOperatorCallScript,
    path: undefined,
    body: command
  });
}
