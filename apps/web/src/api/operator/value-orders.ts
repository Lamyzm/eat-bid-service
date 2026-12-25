/** @module 책임: 운영자 값 배정 순서의 한 달 집계·공고 목록 operation을 계약으로 검증하고 transport 독립으로 수행한다(#1395). */
import {
  operatorValueOrderV1Operations,
  type OperatorValueOrderBoardV1Response,
  type OperatorValueOrderNoticesV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorValueOrderV1Operations;

/** `null`은 거르지 않는다는 뜻이다. 달이 `null`이면 서버가 이번 달로 답한다. */
export interface OperatorValueOrderBoardInput {
  readonly month: string | null;
  readonly areaId: string | null;
}

export interface OperatorValueOrderNoticesInput extends OperatorValueOrderBoardInput {
  readonly businessId: string | null;
  readonly multipleOnly: boolean;
}

export interface OperatorValueOrderPage {
  readonly offset: number;
  readonly limit: number;
}

/** 공고는 처음 12건을 보이고 `더 보기`마다 20건씩 더 읽는다. */
export const FIRST_VALUE_ORDER_PAGE: OperatorValueOrderPage = { offset: 0, limit: 12 };
export const NEXT_VALUE_ORDER_LIMIT = 20;

/** 권한이 그사이 빠진 403만 값으로 돌려준다. 나머지 실패는 던져 화면의 실패 자리가 받는다. */
export type OperatorValueOrderBoardRead =
  | { readonly kind: 'board'; readonly response: OperatorValueOrderBoardV1Response }
  | { readonly kind: 'forbidden' };

export type OperatorValueOrderNoticesRead =
  | { readonly kind: 'notices'; readonly response: OperatorValueOrderNoticesV1Response }
  | { readonly kind: 'forbidden' };

function filterQuery(input: OperatorValueOrderBoardInput) {
  return {
    ...(input.month === null ? {} : { month: input.month }),
    ...(input.areaId === null ? {} : { areaId: input.areaId })
  };
}

export async function getOperatorValueOrderBoardWith(
  request: ContractRequest,
  input: OperatorValueOrderBoardInput & { readonly signal?: AbortSignal }
): Promise<OperatorValueOrderBoardRead> {
  try {
    const response = await request({
      operation: operations.getOperatorValueOrderBoard,
      path: undefined,
      query: filterQuery(input),
      signal: input.signal
    });
    return { kind: 'board', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

export async function listOperatorValueOrderNoticesWith(
  request: ContractRequest,
  input: OperatorValueOrderNoticesInput & OperatorValueOrderPage & { readonly signal?: AbortSignal }
): Promise<OperatorValueOrderNoticesRead> {
  try {
    const response = await request({
      operation: operations.listOperatorValueOrderNotices,
      path: undefined,
      query: {
        ...filterQuery(input),
        ...(input.businessId === null ? {} : { businessId: input.businessId }),
        opened: input.multipleOnly ? 'multiple' : 'all',
        offset: input.offset,
        limit: input.limit
      },
      signal: input.signal
    });
    return { kind: 'notices', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}
