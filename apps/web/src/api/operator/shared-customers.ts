/**
 * @module 책임: 함께 넣은 고객 operation 둘(고객 사업장 판·함께 넣은 공고)을 계약으로 검증하고 transport 독립으로 읽는다(#707).
 * 판과 공고 목록은 고객 화면이 이미 그 고객을 읽은 뒤에 묻는다. 그 사이 사라졌거나 사업장을 뺐으면 404이고 화면은 다시 읽기를 준다.
 */
import {
  operatorSharedCustomerV1Operations,
  type OperatorCustomerSharedCustomersV1Response,
  type OperatorSharedAttemptsV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorSharedCustomerV1Operations;

export type OperatorSharedCustomersRead =
  | { readonly kind: 'board'; readonly response: OperatorCustomerSharedCustomersV1Response }
  | { readonly kind: 'not-found' };

export type OperatorSharedAttemptsRead =
  | { readonly kind: 'attempts'; readonly response: OperatorSharedAttemptsV1Response }
  | { readonly kind: 'not-found' };

export async function getOperatorSharedCustomersWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly signal?: AbortSignal }
): Promise<OperatorSharedCustomersRead> {
  try {
    return {
      kind: 'board',
      response: await request({
        operation: operations.listOperatorCustomerSharedCustomers,
        path: { workspaceId: input.workspaceId },
        signal: input.signal
      })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}

export async function listOperatorSharedAttemptsWith(
  request: ContractRequest,
  input: {
    readonly workspaceId: string;
    readonly registeredBusinessId: string;
    readonly counterpartWorkspaceId: string;
    readonly signal?: AbortSignal;
  }
): Promise<OperatorSharedAttemptsRead> {
  const operation = operations.listOperatorSharedAttempts;
  try {
    return {
      kind: 'attempts',
      response: await request({
        operation,
        path: { workspaceId: input.workspaceId, businessId: input.registeredBusinessId },
        query: operation.querySchema.parse({ with: input.counterpartWorkspaceId }),
        signal: input.signal
      })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}
