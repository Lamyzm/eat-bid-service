/**
 * @module 책임: 참가제한지역 하나의 지난 낙찰 점(`listAreaAwardPoints`)을 계약 query로 읽고, 없는 지역을 예외가 아닌 결과 값으로 돌려준다.
 */
import {
  areaAwardPointsV1Operations,
  type AwardPointCondition,
  type AwardPointPeriod,
  type AwardPointsV1Response
} from '@eatbid/contracts/api/v1/analysis';

import type { ContractRequest } from '../_transport/request-contract';

/**
 * 조건 기준 값(`floorRate`·`baseAmountNear`)은 늘 보내고 켜고 끔은 `off`가 정한다 — 끈 조건도 기준 값이 있어야 서버가 "켜면 남는
 * 건수"를 센다(계약 주석). 기준 값을 모르면(하한율 미관측) 그 조건은 아예 보내지 않는다.
 */
export interface AreaAwardPointsInput {
  readonly eligibilityAreaId: string;
  readonly period: AwardPointPeriod;
  readonly floorRate: string | null;
  readonly baseAmountNear: string | null;
  readonly off: readonly AwardPointCondition[];
  readonly signal?: AbortSignal;
}

export type AreaAwardPointsRead =
  | { readonly kind: 'points'; readonly response: AwardPointsV1Response }
  | { readonly kind: 'not-found' };

export async function listAreaAwardPointsWith(
  request: ContractRequest,
  input: AreaAwardPointsInput
): Promise<AreaAwardPointsRead> {
  const operation = areaAwardPointsV1Operations.listAreaAwardPoints;
  const query = operation.querySchema.parse({
    period: input.period,
    ...(input.floorRate === null ? {} : { floorRate: input.floorRate }),
    ...(input.baseAmountNear === null ? {} : { baseAmountNear: input.baseAmountNear }),
    ...(input.off.length === 0 ? {} : { off: [...input.off] })
  });
  try {
    const response = await request({
      operation,
      path: { eligibilityAreaId: input.eligibilityAreaId },
      query,
      signal: input.signal
    });
    return { kind: 'points', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}
