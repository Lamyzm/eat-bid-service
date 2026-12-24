/** @module 책임: 홈의 칸에 계정 범위와 업체 화면 공개 여부를 나눠 주는 client 껍데기다. 서버가 읽은 값을 받아 context에 얹기만 한다. */
'use client';

import type { ReactNode } from 'react';

import { HomeScopeContext, type HomeScope } from '../_hooks/use-home-scope';

export function HomeProvider({
  value,
  children
}: {
  readonly value: HomeScope;
  readonly children: ReactNode;
}) {
  return <HomeScopeContext value={value}>{children}</HomeScopeContext>;
}
