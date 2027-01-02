/**
 * @module 책임: 운영자 고객 목록·고객 한 명(이용권 판·연락처·사업장 칸 수·맡은 지역 포함)·고객 이름 바꾸기·사업장 삭제·계정 변경 기록·새 고객에서 빼기 operation을
 * 계약으로 검증하고 transport 독립으로 수행한다(#384·#473·#689·#1090).
 */
import {
  operatorAccountPassV1Operations,
  operatorCustomerV1Operations,
  type OperatorAccountPass,
  type OperatorAccountSeatsV1Response,
  type OperatorBusinessSlotsV1Response,
  type OperatorCustomerChangesV1Response,
  type OperatorCustomerListQuery,
  type OperatorCustomerListV1Response,
  type OperatorCustomerV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';
import { getOperatorAccountSeatsWith } from './account-seats';
import { getOperatorBusinessSlotsWith } from './business-slots';

const operations = operatorCustomerV1Operations;

/** 목록 조건이다. 검색어는 주소에 남기지 않으므로 화면이 따로 들고 와 더한다. */
export type OperatorCustomerListInput = Partial<Omit<OperatorCustomerListQuery, 'include'>>;

/** 운영자가 아니면 서버가 403을 낸다. 운영 틀이 먼저 막지만, 그사이 권한이 빠진 경우를 장애가 아니라 "볼 수 없음"으로 그린다. */
export type OperatorCustomerListRead =
  | { readonly kind: 'customers'; readonly response: OperatorCustomerListV1Response }
  | { readonly kind: 'forbidden' };

/** 고객이 남긴 연락받을 번호와 이름이다. 번호가 없으면 운영자는 연락하지 않는다(PDR-0017 결정 5). 이름을 받기 전에 만든 계정은 이름만 비어 있다. */
export interface OperatorCustomerContact {
  readonly phoneNumber: string | null;
  readonly name: string | null;
}

export type OperatorCustomerRead =
  | {
      readonly kind: 'customer';
      readonly customer: OperatorCustomerV1Response;
      readonly pass: OperatorAccountPass;
      readonly contact: OperatorCustomerContact;
      readonly slots: OperatorBusinessSlotsV1Response;
      /** 배포가 겹치는 동안의 옛 서버는 자리를 모른다. 그때만 null이다. */
      readonly seats: OperatorAccountSeatsV1Response | null;
    }
  | { readonly kind: 'not-found' }
  | { readonly kind: 'forbidden' };

export async function listOperatorCustomersWith(
  request: ContractRequest,
  input: OperatorCustomerListInput & { readonly signal?: AbortSignal }
): Promise<OperatorCustomerListRead> {
  const { signal, ...query } = input;
  const operation = operations.listOperatorCustomers;
  const read = (include: OperatorCustomerListQuery['include']) =>
    request({
      operation,
      path: undefined,
      query: operation.querySchema.parse({ ...query, include }),
      signal
    });
  // 칸 수, 칸에 든 사업장, 맡은 지역은 물은 요청에만 실린다. 배포가 겹치는 1~2분은 맡은 지역을 모르는 옛 서버가 400으로 거절하므로 그때만 칸 수까지만
  // 물어 한 번 더 읽는다. 화면은 맡은 지역 칸을 비운다.
  const response = async () => {
    try {
      return await read('seat-areas');
    } catch (error) {
      if (request.isProblem(error) && error.status === 400) return await read('business-slots');
      throw error;
    }
  };
  try {
    return { kind: 'customers', response: await response() };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

/**
 * 고객 화면은 고객 요약과 이용권 판(줄·변경 기록), 연락처, 사업장 칸 수, 맡은 지역을 함께 그린다. 다섯은 다른 operation이라 나란히 묻는다. 고객 요약과
 * 이용권 판, 연락처 가운데 하나라도 404면 없는 고객이다. 연락처와 칸 수를 고객 요약 응답에 더하지 않은 것은 strict 응답에 key를 더하면 배포
 * 사이의 옛 web이 깨지기 때문이다(#682).
 */
export async function getOperatorCustomerWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly signal?: AbortSignal }
): Promise<OperatorCustomerRead> {
  const path = { workspaceId: input.workspaceId };
  try {
    const [customer, pass, contact, slots, seats] = await Promise.all([
      request({
        operation: operations.getOperatorCustomer,
        path,
        // 같은 번호를 등록한 고객의 이름은 물은 요청에만 실린다. 배포 사이의 옛 web이 모르는 key를 거절하지 않게 서버가 그렇게 나눴다.
        query: { include: 'same-number-customers' },
        signal: input.signal
      }),
      request({
        operation: operatorAccountPassV1Operations.getOperatorAccountPass,
        path,
        signal: input.signal
      }),
      request({
        operation: operations.getOperatorCustomerContactPhone,
        path,
        query: { include: 'contact-name' },
        signal: input.signal
      }),
      readBusinessSlots(request, input),
      getOperatorAccountSeatsWith(request, input)
    ]);
    return {
      kind: 'customer',
      customer,
      pass,
      // 배포가 겹치는 동안의 옛 서버는 이름을 싣지 않는다. 그때는 이름이 없는 것과 같게 그린다.
      contact: { phoneNumber: contact.phoneNumber, name: contact.contactName ?? null },
      slots: slots ?? {
        workspaceId: input.workspaceId,
        slots: null,
        activeBusinessCount: customer.businesses.length,
        changes: [],
        asOf: customer.asOf
      },
      seats
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

/**
 * 칸 수 경로만 404면 null이다. 배포가 겹치는 1~2분의 옛 서버에는 그 경로가 없고, 화면은 칸 수를 정하지 않은 고객처럼 그린다. 정말 없는 고객이면 나란히
 * 읽은 고객 요약이 404로 답한다.
 */
async function readBusinessSlots(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly signal?: AbortSignal }
): Promise<OperatorBusinessSlotsV1Response | null> {
  try {
    return await getOperatorBusinessSlotsWith(request, input);
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return null;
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

/**
 * 그 고객의 사업장 하나를 삭제한다. 같은 번호가 여러 고객에 있을 때 운영자가 하는 조치다(#473). 앞 요청의 답만 받지 못했거나 이미 삭제된 사업장이면
 * 서버가 404로 답하는데, 바란 대로 된 것이라 실패로 보지 않는다.
 */
export async function revokeOperatorCustomerBusinessWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly registeredBusinessId: string }
): Promise<void> {
  try {
    await request({
      operation: operations.revokeOperatorCustomerBusiness,
      path: { workspaceId: input.workspaceId, businessId: input.registeredBusinessId }
    });
  } catch (error) {
    if (!request.isProblem(error) || error.status !== 404) throw error;
  }
}

/**
 * 계정 쪽 변경 기록과 새 고객 판정이다. 고객 화면 요약과 따로 묻는다 — 이 읽기가 실패해도 고객 화면 자체는 선다(변경 이력 판만 실패를 말한다).
 */
export type OperatorCustomerChangesRead =
  | { readonly kind: 'changes'; readonly response: OperatorCustomerChangesV1Response }
  | { readonly kind: 'not-found' };

export async function getOperatorCustomerChangesWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly signal?: AbortSignal }
): Promise<OperatorCustomerChangesRead> {
  try {
    return {
      kind: 'changes',
      response: await request({
        operation: operations.listOperatorCustomerChanges,
        path: { workspaceId: input.workspaceId },
        signal: input.signal
      })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}

/** 그 사이 이용권을 받아 새 고객이 아니면 서버가 409를 낸다. 누른 자리가 글로 말하도록 결과로 돌려준다. */
export type DismissNewCustomerResult =
  | { readonly kind: 'dismissed'; readonly response: OperatorCustomerChangesV1Response }
  | { readonly kind: 'not-new' };

export async function dismissOperatorNewCustomerWith(
  request: ContractRequest,
  input: { readonly workspaceId: string }
): Promise<DismissNewCustomerResult> {
  try {
    return {
      kind: 'dismissed',
      response: await request({
        operation: operations.dismissOperatorNewCustomer,
        path: { workspaceId: input.workspaceId }
      })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 409) return { kind: 'not-new' };
    throw error;
  }
}
