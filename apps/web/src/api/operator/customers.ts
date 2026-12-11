/** @module 책임: 운영자 고객 목록·고객 한 명(이용권 판·연락받을 번호 포함)·고객 이름 바꾸기·사업장 빼기 operation을 계약으로 검증하고 transport 독립으로 수행한다(#384·#473). */
import {
  operatorAccountPassV1Operations,
  operatorCustomerV1Operations,
  type OperatorAccountPass,
  type OperatorCustomerListQuery,
  type OperatorCustomerListV1Response,
  type OperatorCustomerV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorCustomerV1Operations;

/** 목록 조건이다. 검색어는 주소에 남기지 않으므로 화면이 따로 들고 와 더한다. */
export type OperatorCustomerListInput = Partial<OperatorCustomerListQuery>;

/** 운영자가 아니면 서버가 403을 낸다. 운영 틀이 먼저 막지만, 그사이 권한이 빠진 경우를 장애가 아니라 "볼 수 없음"으로 그린다. */
export type OperatorCustomerListRead =
  | { readonly kind: 'customers'; readonly response: OperatorCustomerListV1Response }
  | { readonly kind: 'forbidden' };

export type OperatorCustomerRead =
  | {
      readonly kind: 'customer';
      readonly customer: OperatorCustomerV1Response;
      readonly pass: OperatorAccountPass;
      /** 고객이 `내 계정`에 남긴 연락받을 번호다. 남기지 않았으면 `null`이고 운영자는 연락하지 않는다(PDR-0017 결정 5). */
      readonly contactPhone: string | null;
    }
  | { readonly kind: 'not-found' }
  | { readonly kind: 'forbidden' };

export async function listOperatorCustomersWith(
  request: ContractRequest,
  input: OperatorCustomerListInput & { readonly signal?: AbortSignal }
): Promise<OperatorCustomerListRead> {
  const { signal, ...query } = input;
  try {
    return {
      kind: 'customers',
      response: await request({
        operation: operations.listOperatorCustomers,
        path: undefined,
        query: operations.listOperatorCustomers.querySchema.parse(query),
        signal
      })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

/**
 * 고객 화면은 고객 요약과 이용권 판(줄·변경 기록), 연락받을 번호를 함께 그린다. 셋은 다른 operation이라 나란히 묻고, 어느 쪽이든 404면
 * 없는 고객이다. 번호를 고객 요약 응답에 더하지 않은 것은 strict 응답에 key를 더하면 배포 사이의 옛 web이 깨지기 때문이다(#682).
 */
export async function getOperatorCustomerWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly signal?: AbortSignal }
): Promise<OperatorCustomerRead> {
  const path = { workspaceId: input.workspaceId };
  try {
    const [customer, pass, contact] = await Promise.all([
      request({ operation: operations.getOperatorCustomer, path, signal: input.signal }),
      request({
        operation: operatorAccountPassV1Operations.getOperatorAccountPass,
        path,
        signal: input.signal
      }),
      request({ operation: operations.getOperatorCustomerContactPhone, path, signal: input.signal })
    ]);
    return { kind: 'customer', customer, pass, contactPhone: contact.phoneNumber };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

/** 빈 이름은 지우기다(상호 기본 이름으로 돌아감). */
export async function renameOperatorCustomerWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly name: string | null }
): Promise<OperatorCustomerV1Response> {
  return await request({
    operation: operations.renameOperatorCustomer,
    path: { workspaceId: input.workspaceId },
    body: operations.renameOperatorCustomer.bodySchema.parse({ name: input.name })
  });
}

/** 그 고객의 사업장 하나를 뺀다. 같은 번호가 여러 고객에 있을 때 운영자가 하는 조치다(#473). 뺀 뒤의 고객을 돌려받는다. */
export async function revokeOperatorCustomerBusinessWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly registeredBusinessId: string }
): Promise<OperatorCustomerV1Response> {
  return await request({
    operation: operations.revokeOperatorCustomerBusiness,
    path: { workspaceId: input.workspaceId, businessId: input.registeredBusinessId }
  });
}
