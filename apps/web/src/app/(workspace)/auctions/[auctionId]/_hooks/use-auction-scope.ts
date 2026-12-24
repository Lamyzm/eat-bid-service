/**
 * @module 책임: 공고 상세의 칸이 함께 쓰는 사실 — 개인 캐시의 계정과 워크스페이스, 공고, 첫 읽기 시각, 업체 화면 공개 여부, 서버가 첫 읽기에 쓴 조회 조건 — 을 나눠
 * 준다. 조회 조건을 서버에서 한 번만 만들어 브라우저가 같은 열쇠로 이어 읽는다.
 */
'use client';

import { createContext, use } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';

import type { AuctionReads } from '../_utils/first-reads';
import type { Notice } from '../_utils/notice';

export interface AuctionScope {
  readonly scope: PrivateWorkspaceScope;
  readonly notice: Notice;
  /** 서버가 이 화면을 읽은 시각이다. */
  readonly asOf: string;
  /** 업체 상세로 가는 링크를 걸어도 되는가다(#1005). */
  readonly firmPages: boolean;
  readonly reads: AuctionReads;
}

export const AuctionScopeContext = createContext<AuctionScope | null>(null);

export function useAuctionScope(): AuctionScope {
  const scope = use(AuctionScopeContext);
  if (scope === null) throw new Error('공고 상세의 칸은 AuctionProvider 안에서만 씁니다.');
  return scope;
}
