/** @module 책임: 운영자 사업장 지역 보기·바꾸기와 지역 모르는 사업장 목록 operation을 계약으로 검증하고 transport 독립으로 수행한다(#482). */
import {
  operatorBusinessAreaV1Operations,
  type OperatorBusinessAreasV1Response,
  type OperatorUnsetBusinessesV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorBusinessAreaV1Operations;

export async function getOperatorBusinessAreasWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly signal?: AbortSignal }
): Promise<OperatorBusinessAreasV1Response> {
  return await request({
    operation: operations.getOperatorBusinessAreas,
    path: { workspaceId: input.workspaceId },
    signal: input.signal
  });
}

/** 사업장 하나의 운영자 지역을 통째로 바꾼다. 빈 배열은 지우기다. 바꾼 뒤 그 고객의 사업장 지역을 돌려받는다. */
export async function setOperatorBusinessAreasWith(
  request: ContractRequest,
  input: {
    readonly workspaceId: string;
    readonly registeredBusinessId: string;
    readonly codeValueIds: readonly string[];
  }
): Promise<OperatorBusinessAreasV1Response> {
  return await request({
    operation: operations.setOperatorBusinessAreas,
    path: { workspaceId: input.workspaceId, businessId: input.registeredBusinessId },
    body: operations.setOperatorBusinessAreas.bodySchema.parse({
      codeValueIds: [...input.codeValueIds]
    })
  });
}

export async function listOperatorUnsetBusinessesWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal } = {}
): Promise<OperatorUnsetBusinessesV1Response> {
  return await request({
    operation: operations.listOperatorUnsetBusinesses,
    path: undefined,
    signal: input.signal
  });
}
