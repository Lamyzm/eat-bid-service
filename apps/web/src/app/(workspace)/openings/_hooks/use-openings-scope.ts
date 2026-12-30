/** @module 책임: 전국 개찰이 함께 쓰는 고정된 사실 — 개인 캐시의 계정·워크스페이스와 KST 오늘, 처음 여는 날 — 을 나눠 준다. 날짜·지역·사업장은 주소가 갖는다. */
'use client';

import { createContext, use } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';

export interface OpeningsScope {
  readonly owner: PrivateWorkspaceScope;
  /** 화면을 연 날의 KST 날짜다. */
  readonly today: string;
  /** 주소에 날짜가 없을 때 여는 날이다. 서버가 막 읽은 목록으로 정한다. 목록을 못 읽었으면 null이고 브라우저가 받은 목록으로 정한다. */
  readonly landing: string | null;
}

export const OpeningsScopeContext = createContext<OpeningsScope | null>(null);

export function useOpeningsScope(): OpeningsScope {
  const scope = use(OpeningsScopeContext);
  if (scope === null) throw new Error('전국 개찰 화면은 OpeningsProvider 안에서만 씁니다.');
  return scope;
}
