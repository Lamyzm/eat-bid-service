/** @module 책임: RSC에서만 쓰는, 세션 쿠키를 실어 나르는 머리 검색 모두 보기 조회를 예상된 실패까지 결과 값으로 돌려준다. */
import 'server-only';

import type { DirectoryKind, SearchDirectoryV1Response } from '@eatbid/contracts/api/v1/directory';

import { privateServerRequest } from '../_transport/private-server-request.server';
import { searchDirectoryWith } from './search-directory';

/** 로그인 게이트를 지나는 공고 사실 읽기라 개인 adapter를 쓴다(ADR 0032 §12). 장애는 화면이 빈 결과와 구분해 말하도록 값으로 돌려준다. */
export type SearchDirectoryRead =
  | { readonly kind: 'found'; readonly response: SearchDirectoryV1Response }
  | { readonly kind: 'read-failed' };

export async function searchDirectoryFromServer(input: {
  readonly q: string;
  /** 없으면 종류마다 몇 줄과 총수만 묻는다. 검색 화면은 이것으로 탭의 수를 적는다. */
  readonly kind?: DirectoryKind;
}): Promise<SearchDirectoryRead> {
  try {
    return { kind: 'found', response: await searchDirectoryWith(privateServerRequest, input) };
  } catch (error) {
    if (privateServerRequest.isUpstreamUnavailable(error)) return { kind: 'read-failed' };
    throw error;
  }
}
