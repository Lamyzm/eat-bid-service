/**
 * @module 책임: 결과 칸이 함께 쓰는 고정된 사실 — 개인 캐시의 계정·워크스페이스, 이번 달과 처음 여는 달, 업체 화면이 열려 있는지 — 을 나눠 준다. 기간과
 * 사업장은 주소가 갖고 있어 여기 두지 않는다.
 */
'use client';

import { createContext, use } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';

export interface BoardScope {
  readonly owner: PrivateWorkspaceScope;
  readonly thisMonth: string;
  /** 주소에 기간이 없을 때 여는 달이다. 넣은 공고가 있는 가장 최근 달이다. */
  readonly landingMonth: string;
  /** 업체 상세로 가는 링크를 걸어도 되는가다(#1005). 닫혀 있으면 이름만 보인다. */
  readonly firmPages: boolean;
}

export const BoardScopeContext = createContext<BoardScope | null>(null);

export function useBoardScope(): BoardScope {
  const scope = use(BoardScopeContext);
  if (scope === null) throw new Error('결과 칸은 BoardProvider 안에서만 씁니다.');
  return scope;
}
