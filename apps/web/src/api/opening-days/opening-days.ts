/**
 * @module 책임: 개찰일 목록(`listOpeningDays`)과 개찰 하루(`getOpeningDay`)를 검증된 transport로 읽는다. 누가 물어도 같은 공개 사실이고 내 값은 싣지 않는다.
 */
import {
  openingDayV1Operations,
  type OpeningDayV1Response,
  type OpeningDaysV1Response
} from '@eatbid/contracts/api/v1/opening-days';

import type { ContractRequest } from '../_transport/request-contract';

type Signal = { readonly signal?: AbortSignal };

/** 하루의 공고다. 시도는 eaT 공고지역 코드값 id이고 null이면 전국이다(참가제한지역이 아니다, AGENTS 6). */
export interface OpeningDayInput {
  readonly day: string;
  readonly sido: string | null;
}

export async function listOpeningDaysWith(
  request: ContractRequest,
  { signal }: Signal = {}
): Promise<OpeningDaysV1Response> {
  const operation = openingDayV1Operations.listOpeningDays;
  return await request({ operation, path: undefined, query: undefined, signal });
}

export async function getOpeningDayWith(
  request: ContractRequest,
  { day, sido, signal }: OpeningDayInput & Signal
): Promise<OpeningDayV1Response> {
  const operation = openingDayV1Operations.getOpeningDay;
  const query = operation.querySchema.parse(sido === null ? {} : { sido });
  return await request({ operation, path: { day }, query, signal });
}
