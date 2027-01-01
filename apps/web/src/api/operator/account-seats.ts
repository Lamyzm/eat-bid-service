/**
 * @module 책임: 운영자가 계정을 지역과 품목 자리에 넣고 빼는 operation과 자리 목록, 자리 화면에서 고른 고객 읽기를 계약으로 검증하고 transport 독립으로
 * 수행한다(ADR 0152).
 */
import {
  operatorAccountSeatV1Operations,
  operatorCustomerV1Operations,
  type OperatorAccountSeatsV1Response,
  type OperatorBusinessArea,
  type OperatorCustomerName,
  type OperatorSeatAccount,
  type OperatorSeatsV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';
import { getOperatorBusinessAreasWith } from './business-areas';

const operations = operatorAccountSeatV1Operations;

export type OperatorSeatItem = OperatorSeatsV1Response['occupied'][number]['item'];

/** 지역 하나와 품목 하나의 짝이다. 지역은 참가제한지역의 code value id다. */
export interface OperatorSeatPlace {
  readonly areaCodeValueId: string;
  readonly item: OperatorSeatItem;
}

/** 운영자가 아니면 서버가 403을 낸다. 운영 틀이 먼저 막지만, 그사이 권한이 빠진 경우를 장애가 아니라 "볼 수 없음"으로 그린다. */
export type OperatorSeatsRead =
  | { readonly kind: 'seats'; readonly response: OperatorSeatsV1Response }
  | { readonly kind: 'forbidden' };

export async function listOperatorSeatsWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal }
): Promise<OperatorSeatsRead> {
  try {
    return {
      kind: 'seats',
      response: await request({
        operation: operations.listOperatorSeats,
        path: undefined,
        // 시도 `전체`의 공고 수는 물은 요청에만 실린다. 배포가 겹치는 동안의 옛 서버는 이 경로의 query를 읽지 않아 400 없이 그 수만 빠진다.
        query: { include: 'whole-sido' },
        signal: input.signal
      })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

/**
 * 고객 화면이 읽는 그 고객의 자리다. 이 경로만 404면 null이다. 배포가 겹치는 1~2분의 옛 서버에는 그 경로가 없고, 정말 없는 고객이면 나란히 읽은 고객
 * 요약이 404로 답한다.
 */
export async function getOperatorAccountSeatsWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly signal?: AbortSignal }
): Promise<OperatorAccountSeatsV1Response | null> {
  try {
    return await request({
      operation: operations.getOperatorAccountSeats,
      path: { workspaceId: input.workspaceId },
      signal: input.signal
    });
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return null;
    throw error;
  }
}

/** 고객을 자리 하나에 넣는다. 다른 고객이 있어도 들어간다. 이미 들어 있으면 그대로다. */
export async function addOperatorAccountSeatWith(
  request: ContractRequest,
  input: OperatorSeatPlace & { readonly workspaceId: string }
): Promise<OperatorAccountSeatsV1Response> {
  return await request({
    operation: operations.addOperatorAccountSeats,
    path: { workspaceId: input.workspaceId },
    body: operations.addOperatorAccountSeats.bodySchema.parse({
      areaCodeValueIds: [input.areaCodeValueId],
      items: [input.item]
    })
  });
}

export async function removeOperatorAccountSeatWith(
  request: ContractRequest,
  input: Pick<OperatorSeatAccount, 'workspaceId' | 'accountSeatId'>
): Promise<OperatorAccountSeatsV1Response> {
  return await request({
    operation: operations.removeOperatorAccountSeat,
    path: { workspaceId: input.workspaceId, accountSeatId: input.accountSeatId }
  });
}

/** 자리 화면에서 고른 고객이다. 사업장 지역은 최근 12달에 투찰한 지역을 참고로 보일 때 쓴다. */
export type OperatorSeatCustomerRead =
  | {
      readonly kind: 'customer';
      readonly name: OperatorCustomerName;
      readonly businessAreas: readonly OperatorBusinessArea[];
    }
  | { readonly kind: 'not-found' }
  | { readonly kind: 'forbidden' };

export async function getOperatorSeatCustomerWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly signal?: AbortSignal }
): Promise<OperatorSeatCustomerRead> {
  try {
    const [customer, areas] = await Promise.all([
      request({
        operation: operatorCustomerV1Operations.getOperatorCustomer,
        path: { workspaceId: input.workspaceId },
        query: {},
        signal: input.signal
      }),
      getOperatorBusinessAreasWith(request, input)
    ]);
    return { kind: 'customer', name: customer.name, businessAreas: areas.businesses };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}
