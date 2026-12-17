/**
 * @module 책임: 운영 할 일 operation을 계약으로 검증하고 transport 독립으로 읽는다(#701). 권한 없음은 화면이 할 말이 정해진 갈래다. 새 고객 줄의
 * 함께 넣은 고객 요약은 이 web이 읽을 줄 알므로 늘 청한다(`include=shared`, #707).
 */
import {
  operatorTaskV1Operations,
  type OperatorTaskKind,
  type OperatorTaskListV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operation = operatorTaskV1Operations.listOperatorTasks;

export interface OperatorTaskListInput {
  /** 없으면 다섯 종류의 앞 쪽, 있으면 그 종류 전체를 쪽으로 읽는다. */
  readonly kind: OperatorTaskKind | null;
  readonly page: number;
}

export type OperatorTaskListRead =
  | { readonly kind: 'tasks'; readonly response: OperatorTaskListV1Response }
  | { readonly kind: 'forbidden' };

export async function listOperatorTasksWith(
  request: ContractRequest,
  input: OperatorTaskListInput & { readonly signal?: AbortSignal }
): Promise<OperatorTaskListRead> {
  try {
    return {
      kind: 'tasks',
      response: await request({
        operation,
        path: undefined,
        query: operation.querySchema.parse(
          input.kind === null
            ? { page: input.page, include: 'shared' }
            : { kind: input.kind, page: input.page, include: 'shared' }
        ),
        signal: input.signal
      })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}
