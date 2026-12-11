/**
 * @module 책임: 함께 넣은 고객 operation(고객 사업장 판·업체 판·함께 넣은 공고)을 계약으로 검증하고 transport 독립으로 읽는다(#707, #712).
 * 판과 공고 목록은 고객 화면이 이미 그 고객을 읽은 뒤에 묻는다. 그 사이 사라졌거나 사업장을 뺐으면 404이고 화면은 다시 읽기를 준다.
 */
import {
  operatorSharedCustomerV1Operations,
  type OperatorCustomerSharedCustomersV1Response,
  type OperatorFirmSharedCustomersV1Response,
  type OperatorSharedAttemptsV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorSharedCustomerV1Operations;

export type OperatorSharedCustomersRead =
  | { readonly kind: 'board'; readonly response: OperatorCustomerSharedCustomersV1Response }
  | { readonly kind: 'not-found' };

export type OperatorFirmSharedCustomersRead =
  | { readonly kind: 'board'; readonly response: OperatorFirmSharedCustomersV1Response }
  | { readonly kind: 'not-found' };

/** 함께 넣은 공고의 대상 쪽이다. 고객 화면은 사업장 하나, 업체 화면은 업체 하나다. */
export type OperatorSharedAttemptsSource =
  | {
      readonly kind: 'business';
      readonly workspaceId: string;
      readonly registeredBusinessId: string;
    }
  | { readonly kind: 'firm'; readonly supplierPartyId: string };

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

export async function getOperatorFirmSharedCustomersWith(
  request: ContractRequest,
  input: { readonly supplierPartyId: string; readonly signal?: AbortSignal }
): Promise<OperatorFirmSharedCustomersRead> {
  try {
    return {
      kind: 'board',
      response: await request({
        operation: operations.listOperatorFirmSharedCustomers,
        path: { supplierPartyId: input.supplierPartyId },
        signal: input.signal
      })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}

/** 상대가 그 사이 세는 고객에서 빠졌거나 그 업체의 우리 고객이 되었으면 404다. 화면은 다시 읽기를 준다. */
export async function listOperatorFirmSharedAttemptsWith(
  request: ContractRequest,
  input: {
    readonly supplierPartyId: string;
    readonly counterpartWorkspaceId: string;
    readonly signal?: AbortSignal;
  }
): Promise<OperatorSharedAttemptsRead> {
  const operation = operations.listOperatorFirmSharedAttempts;
  try {
    return {
      kind: 'attempts',
      response: await request({
        operation,
        path: { supplierPartyId: input.supplierPartyId },
        query: operation.querySchema.parse({ with: input.counterpartWorkspaceId }),
        signal: input.signal
      })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}
