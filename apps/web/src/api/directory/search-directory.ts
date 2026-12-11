/** @module 책임: 머리 검색(학교·참가제한지역·공고번호)을 searchDirectory operation 계약으로 묻는 transport 독립 함수를 소유한다. */
import {
  directoryV1Operations,
  type DirectoryKind,
  type SearchDirectoryV1Response
} from '@eatbid/contracts/api/v1/directory';

import type { ContractRequest } from '../_transport/request-contract';

export interface SearchDirectoryInput {
  readonly q: string;
  /** 없으면 팔레트(종류마다 세 줄), 있으면 그 종류만 모두 보기(#321). */
  readonly kind?: DirectoryKind;
  readonly signal?: AbortSignal;
}

export async function searchDirectoryWith(
  request: ContractRequest,
  input: SearchDirectoryInput
): Promise<SearchDirectoryV1Response> {
  return request({
    operation: directoryV1Operations.searchDirectory,
    path: undefined,
    query: input.kind === undefined ? { q: input.q } : { q: input.q, kind: input.kind },
    signal: input.signal
  });
}
