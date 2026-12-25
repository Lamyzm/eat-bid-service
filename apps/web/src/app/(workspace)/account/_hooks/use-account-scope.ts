/**
 * @module 책임: 내 계정의 칸이 함께 쓰는 사실 — 개인 캐시의 계정·워크스페이스, 고칠 수 있는지, 업체 화면이 열려 있는지, 서버가 정한 오늘과 지난 1년 —
 * 을 나눠 준다. 칸은 이것 하나만 알면 자기 자료를 스스로 읽는다.
 */
'use client';

import { createContext, use } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';

/** 서버가 요청 때 정해 넘기는 것이다. 브라우저에서는 KST 날짜를 셈하지 않는다(`instant-clock`). */
export interface AccountFacts {
  /** 업체 상세로 가는 링크를 걸어도 되는가다(#1005). 닫혀 있으면 이름만 보인다. */
  readonly firmPages: boolean;
  /** 오늘 KST 날짜(`2026-12-25`)다. 이용권의 남은 날을 센다. */
  readonly today: string;
  /** 사업장 성적을 세는 지난 1년(11달 전~이번 달)이다. */
  readonly year: { readonly fromMonth: string; readonly throughMonth: string };
}

export interface AccountScope extends AccountFacts {
  readonly scope: PrivateWorkspaceScope;
  /** 관리자만 고칠 수 있다. 서버가 최종 판정하고 화면은 까닭을 말하거나 단추를 감출 뿐이다. */
  readonly canWrite: boolean;
  /** 로그인한 구글 계정의 가린 메일이다. 없으면 이름이고, 그것도 없으면 null이다. */
  readonly accountLabel: string | null;
}

export const AccountScopeContext = createContext<AccountScope | null>(null);

export function useAccountScope(): AccountScope {
  const scope = use(AccountScopeContext);
  if (scope === null) throw new Error('내 계정의 칸은 AccountScopeContext 안에서만 씁니다.');
  return scope;
}
