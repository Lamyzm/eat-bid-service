/**
 * @module 책임: `내 지역 최근 낙찰` operation을 계약 query로 호출하고, 남의 사업장(403)을 결과 값으로 돌려준다. 결과 첫 화면의 읽기는
 * `result-board.ts`가 갖는다.
 */
import { myAreaAwardsV1Operations, type MyAreaAwardsV1Response } from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';

export type MyAreaAwardsRead =
  | { readonly kind: 'awards'; readonly response: MyAreaAwardsV1Response }
  // 이 계정의 사업장이 아닌 `businessId`이거나 계정 초기화 전이다. 화면은 권한 없음으로 말한다.
  | { readonly kind: 'forbidden' };

export async function listMyAreaAwardsWith(
  request: ContractRequest,
  input: {
    readonly businessIds: readonly string[];
    readonly cursor?: string;
    readonly signal?: AbortSignal;
  }
): Promise<MyAreaAwardsRead> {
  const operation = myAreaAwardsV1Operations.listMyAreaAwards;
  const query = operation.querySchema.parse({
    ...(input.businessIds.length === 0 ? {} : { businessId: [...input.businessIds] }),
    ...(input.cursor === undefined ? {} : { cursor: input.cursor })
  });
  try {
    return {
      kind: 'awards',
      response: await request({ operation, path: undefined, query, signal: input.signal })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}
