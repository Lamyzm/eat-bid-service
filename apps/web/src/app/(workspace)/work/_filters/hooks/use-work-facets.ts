/**
 * @module 책임: 지금 조건의 조건 판 숫자(`getMyBidBoardFacets`)를 읽어 판이 그릴 상태 하나로 돌려준다. 숫자를 못 읽으면 판은 숫자 없이 열린다 —
 * 목록을 막을 일이 아니다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import {
  workBoardQueries,
  type PrivateWorkspaceScope,
  type WorkBoardConditions,
  type WorkFacetsRead
} from '@/api/account';

export type WorkFacets = Extract<WorkFacetsRead, { kind: 'facets' }>['response'] | null;

export function useWorkFacets(
  scope: PrivateWorkspaceScope,
  conditions: WorkBoardConditions
): WorkFacets {
  const query = useQuery(workBoardQueries.facets(scope, conditions));
  return query.data?.kind === 'facets' ? query.data.response : null;
}
