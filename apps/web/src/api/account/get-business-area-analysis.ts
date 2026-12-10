/** @module 책임: 심화 분석 operation을 계약 query로 호출하고, 사라진 사업장·없는 지역을 예외가 아닌 결과 값으로 돌려준다. */
import { areaAnalysisV1Operations, type AreaAnalysisV1Response } from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';

/**
 * 404는 둘이다 — 목록을 읽은 뒤 사업장을 지웠거나, 주소에 남은 지역 id가 참가제한지역이 아니다. 둘 다 화면이 다른 길(다른 사업장·
 * 기본 지역)로 다시 읽을 일이라 값으로 돌려준다. 403은 "이 계정으로는 볼 수 없다"는 상태라 값으로 돌린다. 그 밖의 실패는
 * 던져 화면의 실패 갈래가 다룬다.
 */
export type BusinessAreaAnalysisRead =
  | { readonly kind: 'analysis'; readonly response: AreaAnalysisV1Response }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'not-found' };

export interface BusinessAreaAnalysisInput {
  readonly businessId: string;
  /** KST 달(`2026-01`)이다. 두 달을 모두 포함하고 12달을 넘기지 않는다. */
  readonly fromMonth: string;
  readonly throughMonth: string;
  /** 하한율 `90.000` 꼴이다. */
  readonly floorRate: string;
  /** 참가제한지역 코드값 id다. 비우면 서버가 이 사업장이 가장 많이 넣은 시군구를 고른다. */
  readonly eligibilityAreaId: string | null;
  readonly signal?: AbortSignal;
}

export async function getBusinessAreaAnalysisWith(
  request: ContractRequest,
  input: BusinessAreaAnalysisInput
): Promise<BusinessAreaAnalysisRead> {
  const operation = areaAnalysisV1Operations.getBusinessAreaAnalysis;
  try {
    const response = await request({
      operation,
      path: { businessId: input.businessId },
      query: {
        fromMonth: input.fromMonth,
        throughMonth: input.throughMonth,
        floorRate: input.floorRate,
        ...(input.eligibilityAreaId === null ? {} : { eligibilityAreaId: input.eligibilityAreaId })
      },
      signal: input.signal
    });
    return { kind: 'analysis', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}
