/** @module 책임: 넣을 공고의 칸에 계정 범위와 서버의 오늘을 나눠 주는 client 껍데기다. 서버가 읽은 값을 받아 context에 얹기만 한다. */
'use client';

import type { ReactNode } from 'react';

import { NoticeScopeContext, type NoticeScope } from '../_hooks/use-notice-scope';

export function NoticeProvider({
  value,
  children
}: {
  readonly value: NoticeScope;
  readonly children: ReactNode;
}) {
  return <NoticeScopeContext value={value}>{children}</NoticeScopeContext>;
}
