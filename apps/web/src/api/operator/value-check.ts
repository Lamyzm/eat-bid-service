/**
 * @module 책임: 운영자 확인 대상 목록·넣기·빼기와 다시 계산한 성적 operation을 계약으로 검증하고 transport 독립으로 수행한다(#444, ADR 0090
 * 결정 8).
 */
import {
  operatorValueCheckV1Operations,
  type ValueCheckCommandResult,
  type ValueCheckScoreV1Response,
  type ValueCheckTargetsV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorValueCheckV1Operations;

export async function listValueCheckTargetsWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal } = {}
): Promise<ValueCheckTargetsV1Response> {
  return await request({
    operation: operations.listValueCheckTargets,
    path: undefined,
    signal: input.signal
  });
}

export async function getValueCheckScoreWith(
  request: ContractRequest,
  input: {
    readonly valueCheckTargetId: string;
    /** 개찰 달 범위다. 없으면 서버가 성적 끝 달까지 지난 1년을 낸다(#1041). */
    readonly range?: { readonly from: string; readonly to: string };
    readonly signal?: AbortSignal;
  }
): Promise<ValueCheckScoreV1Response> {
  return await request({
    operation: operations.getValueCheckScore,
    path: { valueCheckTargetId: input.valueCheckTargetId },
    // 모델별 줄과 이번 달 선정을 함께 받는다(#1041). 옛 server는 이 query를 읽지 않아 models 없이 답한다.
    query:
      input.range === undefined
        ? { include: 'models' }
        : { include: 'models', from: input.range.from, to: input.range.to },
    signal: input.signal
  });
}

/** 번호는 서버가 등록 사업자와 같은 대조 규칙으로 업체 하나에 잇는다. 번호가 업체 둘을 가리키면 거절 결과로 돌아온다. */
export async function addValueCheckTargetWith(
  request: ContractRequest,
  input: {
    readonly businessNumber: string;
    readonly reason: string;
    /** 재생할 끝난 달 수다. 없으면 서버가 지난 1년으로 넣는다. */
    readonly periodMonths?: 12 | 24 | 36;
  }
): Promise<ValueCheckCommandResult> {
  return await request({
    operation: operations.addValueCheckTarget,
    path: undefined,
    body: operations.addValueCheckTarget.bodySchema.parse(input)
  });
}

export async function removeValueCheckTargetWith(
  request: ContractRequest,
  input: { readonly valueCheckTargetId: string }
): Promise<ValueCheckCommandResult> {
  return await request({
    operation: operations.removeValueCheckTarget,
    path: { valueCheckTargetId: input.valueCheckTargetId }
  });
}
