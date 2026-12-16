/**
 * @module 책임: 심화 분석 지역 공개 사실 operation 셋(전국·지역 요약·지역 분포)을 계약 query로 호출하고, 없는 지역을 예외가 아닌 결과 값으로 돌려준다.
 */
import {
  areaMarketV1Operations,
  type AreaDistributionV1Response,
  type AreaSummaryV1Response,
  type AwardPointPeriod,
  type NationalAreasV1Response
} from '@eatbid/contracts/api/v1/analysis';

import type { ContractRequest } from '../_transport/request-contract';

/** 심화 분석 세 탭이 고르는 조건은 기간 하나다. 낙찰 방식·하한율·품목 조건은 지역 상세(A5)가 더한다. */
export interface AreaPeriodInput {
  readonly period: AwardPointPeriod;
  readonly signal?: AbortSignal;
}

export interface AreaInput extends AreaPeriodInput {
  readonly eligibilityAreaId: string;
}

/**
 * 주소에 남은 지역 id가 참가제한지역이 아니면 404다. 화면은 그 지역 대신 기본 지역을 고를 일이라 값으로 돌려준다. 그 밖의 실패는
 * 던져 화면의 실패 갈래가 다룬다.
 */
export type AreaRead<T> =
  | { readonly kind: 'ok'; readonly response: T }
  | { readonly kind: 'not-found' };

export async function getNationalAreasWith(
  request: ContractRequest,
  input: AreaPeriodInput
): Promise<NationalAreasV1Response> {
  const operation = areaMarketV1Operations.getNationalAreas;
  return await request({
    operation,
    path: undefined,
    query: operation.querySchema.parse({ period: input.period }),
    signal: input.signal
  });
}

async function readArea<T>(read: () => Promise<T>, request: ContractRequest): Promise<AreaRead<T>> {
  try {
    return { kind: 'ok', response: await read() };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}

export async function getAreaSummaryWith(
  request: ContractRequest,
  input: AreaInput
): Promise<AreaRead<AreaSummaryV1Response>> {
  const operation = areaMarketV1Operations.getAreaSummary;
  return await readArea(
    () =>
      request({
        operation,
        path: { eligibilityAreaId: input.eligibilityAreaId },
        query: operation.querySchema.parse({ period: input.period }),
        signal: input.signal
      }),
    request
  );
}

export async function getAreaDistributionWith(
  request: ContractRequest,
  input: AreaInput
): Promise<AreaRead<AreaDistributionV1Response>> {
  const operation = areaMarketV1Operations.getAreaDistribution;
  return await readArea(
    () =>
      request({
        operation,
        path: { eligibilityAreaId: input.eligibilityAreaId },
        query: operation.querySchema.parse({ period: input.period }),
        signal: input.signal
      }),
    request
  );
}
