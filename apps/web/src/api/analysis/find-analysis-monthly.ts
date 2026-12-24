/** @module 책임: 적용된 비교조건을 findAnalysisMonthly operation query로 옮기고 달마다 요약을 transport 독립으로 조회한다. */
import {
  analysisV1Operations,
  type AnalysisMonthlyV1Response,
  type OperationQueryInput
} from '@eatbid/contracts/api/v1/analysis';

import type { ContractRequest } from '../_transport/request-contract';
import { mapAnalysisResourceError } from './analysis-resource-error';

export type AnalysisMonthlyQueryInput = OperationQueryInput<
  typeof analysisV1Operations.findMonthly
>;

export async function findAnalysisMonthlyWith(
  request: ContractRequest,
  input: AnalysisMonthlyQueryInput & { readonly signal?: AbortSignal }
): Promise<AnalysisMonthlyV1Response> {
  const { signal, ...condition } = input;
  const operation = analysisV1Operations.findMonthly;
  const query = operation.querySchema.parse(condition);
  try {
    return await request({ operation, path: {}, query, signal });
  } catch (error) {
    throw mapAnalysisResourceError(request, error);
  }
}
