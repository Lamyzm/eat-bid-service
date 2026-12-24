/** @module 책임: 수집 표지 조회(getIntakeStatus)를 operation 계약으로 검증하고 transport 독립으로 수행한다(ADR 0121 결정 4). */
import { intakeV1Operations, type IntakeStatusV1Response } from '@eatbid/contracts/api/v1/intake';

import type { ContractRequest } from '../_transport/request-contract';

/**
 * 503(수집 원장을 못 읽음)을 값으로 바꾸지 않고 던진다. 표지를 못 읽으면 화면은 `마지막 수집 –`로 그리고 목록은 그대로 두는데,
 * 그 갈래는 query의 실패를 받는 hook이 고른다 — 실패 종류에 따라 화면이 할 말이 달라지지 않는다.
 */
export async function getIntakeStatusWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal } = {}
): Promise<IntakeStatusV1Response> {
  return request({
    operation: intakeV1Operations.getIntakeStatus,
    path: undefined,
    signal: input.signal
  });
}

/** 홈이 30초마다 읽는 표지다. 화면에 보이는 공고와 결과가 몇 시 수집까지 담았는지(`noticesThrough`·`resultsThrough`)를 함께 묻는다(#1243). */
export async function getIntakeMarksWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal } = {}
): Promise<IntakeStatusV1Response> {
  return await request({
    operation: intakeV1Operations.getIntakeStatus,
    path: undefined,
    query: { include: ['visible-through'] },
    signal: input.signal
  });
}
