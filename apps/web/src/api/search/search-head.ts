/** @module 책임: 머리 찾기 조회(`search`)와 opt-in 업체 묶음(`include=firms`, #1005)을 operation 계약으로 검증하고 transport 독립으로 수행한다(#938). */
import { searchV1Operations, type HeadSearchV1Response } from '@eatbid/contracts/api/v1/search';

import type { ContractRequest } from '../_transport/request-contract';

/** 503은 값으로 바꾸지 않고 던진다 — 판은 query의 실패를 받는 hook이 `찾지 못했어요` 한 줄로 고른다. */
export async function searchHeadWith(
  request: ContractRequest,
  input: { readonly q: string; readonly firms?: boolean; readonly signal?: AbortSignal }
): Promise<HeadSearchV1Response> {
  return request({
    operation: searchV1Operations.search,
    path: undefined,
    // 업체 묶음은 업체 화면 플래그가 켜진 web만 청한다. 안 보내면 응답에 `firms` key가 없다.
    query: input.firms === true ? { q: input.q, include: 'firms' } : { q: input.q },
    signal: input.signal
  });
}
