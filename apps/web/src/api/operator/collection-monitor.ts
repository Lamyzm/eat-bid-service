/** @module 책임: 운영자 수집 관제 보드·모드 상세 operation을 계약으로 검증하고 transport 독립으로 수행한다(#576, ADR 0092). */
import {
  operatorCollectionMonitorV1Operations,
  type CollectionBoardV1Response,
  type CollectionSourceDetailV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorCollectionMonitorV1Operations;

/**
 * 403은 운영 틀이 먼저 막지만 그사이 권한이 빠진 경우라 장애가 아니라 "볼 수 없음"이다. 503(원장을 읽을 권한·연결이 없음)은
 * 화면이 할 말이 없는 실패라 값으로 바꾸지 않고 던진다 — route의 `error.tsx`가 받는다.
 */
export type CollectionBoardRead =
  | { readonly kind: 'board'; readonly response: CollectionBoardV1Response }
  | { readonly kind: 'forbidden' };

export type CollectionSourceRead =
  | { readonly kind: 'source'; readonly response: CollectionSourceDetailV1Response }
  | { readonly kind: 'not-found' }
  | { readonly kind: 'forbidden' };

export async function getCollectionBoardWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal } = {}
): Promise<CollectionBoardRead> {
  try {
    return {
      kind: 'board',
      response: await request({
        operation: operations.getCollectionBoard,
        path: undefined,
        signal: input.signal
      })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

export async function getCollectionSourceWith(
  request: ContractRequest,
  input: { readonly collectionSourceId: string; readonly signal?: AbortSignal }
): Promise<CollectionSourceRead> {
  try {
    return {
      kind: 'source',
      response: await request({
        operation: operations.getCollectionSourceDetail,
        path: { collectionSourceId: input.collectionSourceId },
        signal: input.signal
      })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}
