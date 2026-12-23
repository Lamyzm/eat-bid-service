/** @module 책임: 적용된 비교조건을 조건 막대의 판 셋(지역·품목·기관) operation query로 옮기고 transport 독립 조회를 수행한다. */
import {
  analysisV1Operations,
  type AnalysisFilterValue,
  type AnalysisItemOptionsV1Response,
  type AnalysisOrganizationOptionsV1Response,
  type AnalysisRegionOptionsV1Response,
  type OperationQueryInput
} from '@eatbid/contracts/api/v1/analysis';

import type { ContractRequest } from '../_transport/request-contract';
import { mapAnalysisResourceError } from './analysis-resource-error';
import { analysisTimeSeriesQueryOf } from './find-analysis-time-series';

export type AnalysisRegionOptionsQueryInput = OperationQueryInput<
  typeof analysisV1Operations.findRegionOptions
>;
export type AnalysisItemOptionsQueryInput = OperationQueryInput<
  typeof analysisV1Operations.findItemOptions
>;
export type AnalysisOrganizationOptionsQueryInput = OperationQueryInput<
  typeof analysisV1Operations.findOrganizationOptions
>;

/*
 * 세 판은 그림과 **같은 조건**을 물어야 한다. 그래서 시간축 query를 그대로 만들고 그 판이 지금 펼친 자리(고른 시도, 적고 있는
 * 검색어)만 더 얹는다 — 조건을 여기서 다시 적으면 조건 막대의 건수와 그림의 표본 수가 서로 다른 집합을 세게 된다.
 */
export function analysisRegionOptionsQueryOf(
  filter: AnalysisFilterValue,
  sido: string | null
): AnalysisRegionOptionsQueryInput {
  return { ...analysisTimeSeriesQueryOf(filter), ...(sido === null ? {} : { sido }) };
}

export function analysisItemOptionsQueryOf(filter: AnalysisFilterValue): AnalysisItemOptionsQueryInput {
  return analysisTimeSeriesQueryOf(filter);
}

export function analysisOrganizationOptionsQueryOf(
  filter: AnalysisFilterValue,
  organizationQuery: string | null
): AnalysisOrganizationOptionsQueryInput {
  return {
    ...analysisTimeSeriesQueryOf(filter),
    ...(organizationQuery === null ? {} : { organizationQuery })
  };
}

type WithSignal<Input> = Input & { readonly signal?: AbortSignal };

export async function findAnalysisRegionOptionsWith(
  request: ContractRequest,
  input: WithSignal<AnalysisRegionOptionsQueryInput>
): Promise<AnalysisRegionOptionsV1Response> {
  const { signal, ...condition } = input;
  const operation = analysisV1Operations.findRegionOptions;
  try {
    return await request({ operation, path: {}, query: operation.querySchema.parse(condition), signal });
  } catch (error) {
    throw mapAnalysisResourceError(request, error);
  }
}

export async function findAnalysisItemOptionsWith(
  request: ContractRequest,
  input: WithSignal<AnalysisItemOptionsQueryInput>
): Promise<AnalysisItemOptionsV1Response> {
  const { signal, ...condition } = input;
  const operation = analysisV1Operations.findItemOptions;
  try {
    return await request({ operation, path: {}, query: operation.querySchema.parse(condition), signal });
  } catch (error) {
    throw mapAnalysisResourceError(request, error);
  }
}

export async function findAnalysisOrganizationOptionsWith(
  request: ContractRequest,
  input: WithSignal<AnalysisOrganizationOptionsQueryInput>
): Promise<AnalysisOrganizationOptionsV1Response> {
  const { signal, ...condition } = input;
  const operation = analysisV1Operations.findOrganizationOptions;
  try {
    return await request({ operation, path: {}, query: operation.querySchema.parse(condition), signal });
  } catch (error) {
    throw mapAnalysisResourceError(request, error);
  }
}
