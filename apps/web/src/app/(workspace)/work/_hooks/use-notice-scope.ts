/** @module 책임: 넣을 공고의 칸이 함께 쓰는 두 사실 — 개인 캐시의 계정·워크스페이스와 서버가 첫 화면을 그린 날 — 을 나눠 준다. */
'use client';

import { createContext, use } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';

export interface NoticeScope {
  readonly scope: PrivateWorkspaceScope;
  /** 서버가 첫 화면을 그린 KST 날이다. 자정을 넘긴 뒤에는 수집 표지의 시각이 이긴다(`use-today`). */
  readonly firstDay: string;
}

export const NoticeScopeContext = createContext<NoticeScope | null>(null);

export function useNoticeScope(): NoticeScope {
  const scope = use(NoticeScopeContext);
  if (scope === null) throw new Error('넣을 공고의 칸은 NoticeProvider 안에서만 씁니다.');
  return scope;
}
