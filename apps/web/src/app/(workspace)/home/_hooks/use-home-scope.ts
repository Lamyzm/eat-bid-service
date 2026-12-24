/**
 * @module 책임: 홈의 칸이 함께 쓰는 두 사실 — 개인 캐시의 계정·워크스페이스와 업체 화면이 열려 있는지 — 을 나눠 준다. 칸은 이것 하나만 알면 자기 자료를
 * 스스로 읽으므로, 화면(`page.tsx`)이 칸마다 값을 넘기지 않는다.
 */
'use client';

import { createContext, use } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';

export interface HomeScope {
  readonly scope: PrivateWorkspaceScope;
  /** 업체 상세로 가는 링크를 걸어도 되는가다(#1005). 닫혀 있으면 이름만 보인다. */
  readonly firmPages: boolean;
}

export const HomeScopeContext = createContext<HomeScope | null>(null);

export function useHomeScope(): HomeScope {
  const scope = use(HomeScopeContext);
  if (scope === null) throw new Error('홈의 칸은 HomeProvider 안에서만 씁니다.');
  return scope;
}
