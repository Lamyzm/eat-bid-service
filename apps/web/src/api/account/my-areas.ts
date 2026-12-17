/**
 * @module 책임: 계정 몫 지역 operation 둘(내 지역 목록·지역 하나의 내 성적)을 계약 query로 호출하고, 권한 없음·없는 지역을 결과 값으로 돌려준다.
 */
import type { AreaBaseAmountBand, AwardPointPeriod } from '@eatbid/contracts/api/v1/analysis';
import {
  myAreasV1Operations,
  type MyAreaRecordV1Response,
  type MyAreasOverviewV1Response
} from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';

/** 계정 초기화 전이면 403이다. 화면은 사업장 등록으로 보낼 일이라 값으로 돌려준다. */
export type MyAreasOverviewRead =
  | { readonly kind: 'overview'; readonly response: MyAreasOverviewV1Response }
  | { readonly kind: 'forbidden' };

/** 없는 지역(404)과 권한 없음(403)은 그 판만 비울 일이라 값이다. */
export type MyAreaRecordRead =
  | { readonly kind: 'record'; readonly response: MyAreaRecordV1Response }
  | { readonly kind: 'not-found' }
  | { readonly kind: 'forbidden' };

export async function getMyAreasOverviewWith(
  request: ContractRequest,
  input: { readonly period: AwardPointPeriod; readonly signal?: AbortSignal }
): Promise<MyAreasOverviewRead> {
  const operation = myAreasV1Operations.getMyAreasOverview;
  try {
    const response = await request({
      operation,
      path: undefined,
      query: operation.querySchema.parse({ period: input.period }),
      signal: input.signal
    });
    return { kind: 'overview', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

export async function getMyAreaRecordWith(
  request: ContractRequest,
  input: {
    readonly eligibilityAreaId: string;
    readonly period: AwardPointPeriod;
    /** 지역 상세의 조건이다. 공개 숫자와 같은 조건으로 세야 성적과 요약이 같은 공고를 본다. 비면 그 축을 보내지 않는다. */
    readonly floorRate?: string | null;
    readonly baseAmountBand?: AreaBaseAmountBand | null;
    readonly signal?: AbortSignal;
  }
): Promise<MyAreaRecordRead> {
  const operation = myAreasV1Operations.getMyAreaRecord;
  try {
    const response = await request({
      operation,
      path: { eligibilityAreaId: input.eligibilityAreaId },
      query: operation.querySchema.parse({
        period: input.period,
        ...((input.floorRate ?? null) === null ? {} : { floorRate: input.floorRate }),
        ...((input.baseAmountBand ?? null) === null ? {} : { baseAmountBand: input.baseAmountBand })
      }),
      signal: input.signal
    });
    return { kind: 'record', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}
