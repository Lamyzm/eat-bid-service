/**
 * @module 책임: 지금 조건의 넣을 공고 목록을 읽어 화면이 고를 상태 하나(`{ kind }`)로 돌려준다. 조건을 바꾸는 동안에는 앞 목록을 그대로 둔다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import {
  workBoardQueries,
  type PrivateWorkspaceScope,
  type WorkBoardConditions
} from '@/api/account';
import {
  isListedWorkBoard,
  type WorkBoardResponse
} from '@/app/(workspace)/work/_utils/listed-work-board';

export type { WorkBoardResponse };

export type WorkBoardState =
  | { readonly kind: 'pending' }
  | { readonly kind: 'ready'; readonly response: WorkBoardResponse; readonly refreshing: boolean }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'failed' };

export function useWorkBoard(
  scope: PrivateWorkspaceScope,
  conditions: WorkBoardConditions
): WorkBoardState {
  const query = useQuery(workBoardQueries.board(scope, conditions));
  const read = query.data;
  if (read === undefined) return query.isError ? { kind: 'failed' } : { kind: 'pending' };
  if (read.kind === 'forbidden') return { kind: 'forbidden' };
  // 사업장 지역으로 고른 응답은 늘 목록 갈래다. 관심 지역 갈래가 오면 내 사업장 공고처럼 보이지 않게 실패로 닫는다.
  if (!isListedWorkBoard(read.response)) return { kind: 'failed' };
  return { kind: 'ready', response: read.response, refreshing: query.isPlaceholderData };
}
