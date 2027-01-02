/**
 * @module 책임: 운영자가 고객과 같은 화면을 점검하는 체험 계정의 번호를 찾고 그 계정에 사업자번호를 넣는 operation을 계약으로 검증하고 transport 독립으로
 * 수행한다(ADR 0159 결정 7).
 */
import {
  operatorTrialAccountV1Operations,
  type AddOperatorTrialBusinessV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorTrialAccountV1Operations;

/**
 * 체험 계정의 번호다. 만들지 않았으면 null이다. 서버가 답하지 못한 때(이 경로를 모르는 옛 서버의 404, 운영자가 아닌 403, 서버 결함)도 null로 본다.
 * 점검에 쓰는 링크 하나와 번호 칸 때문에 고객 목록과 고객 화면이 함께 막히면 안 된다. 연결이 끊긴 것처럼 답 자체가 없으면 던진다.
 */
export async function getOperatorTrialAccountWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal }
): Promise<string | null> {
  try {
    const { workspaceId } = await request({
      operation: operations.getOperatorTrialAccount,
      path: undefined,
      signal: input.signal
    });
    return workspaceId;
  } catch (error) {
    if (request.isProblem(error)) return null;
    throw error;
  }
}

/** 체험 계정에 번호 하나를 넣는다. 이미 넣은 번호와 가득 찬 계정은 실패가 아니라 답의 갈래다. 고객 계정의 번호를 주면 서버가 404로 거절한다. */
export async function addOperatorTrialBusinessWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly businessNumber: string }
): Promise<AddOperatorTrialBusinessV1Response> {
  const operation = operations.addOperatorTrialBusiness;
  return await request({
    operation,
    path: { workspaceId: input.workspaceId },
    body: operation.bodySchema.parse({ businessNumber: input.businessNumber })
  });
}
