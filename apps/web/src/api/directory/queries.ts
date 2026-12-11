/** @module 책임: 머리 검색 query key 계층과 queryOptions를 소유한다. */
import type { DirectoryKind } from '@eatbid/contracts/api/v1/directory';
import { queryOptions } from '@tanstack/react-query';

import { queryFreshness } from '@/shared/lib/time-policy';

import type { ContractRequest } from '../_transport/request-contract';
import { searchDirectoryWith } from './search-directory';

/**
 * 검색 결과는 워크스페이스와 무관한 공개 사실이라 개인 하위 트리 밖에 둔다. 검색어와 종류가 곧 질문이므로 둘 다 key에 담는다 —
 * 팔레트(종류 없음)와 모두 보기(종류 있음)는 줄 수가 달라 같은 자리를 쓰면 안 된다.
 */
export const directoryQueryKeys = {
  all: () => ['directory'] as const,
  search: (q: string, kind: DirectoryKind | null) =>
    [...directoryQueryKeys.all(), 'search', q, kind] as const
};

export function createDirectoryQueries(request: ContractRequest) {
  return {
    search(q: string, kind: DirectoryKind | null = null) {
      return queryOptions({
        queryKey: directoryQueryKeys.search(q, kind),
        queryFn: ({ signal }) =>
          searchDirectoryWith(request, { q, kind: kind ?? undefined, signal }),
        staleTime: queryFreshness.directorySearch
      });
    }
  };
}
